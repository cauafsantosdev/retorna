from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.errors import AppError
from app.orders import checklists
from app.orders.models import OrderEvent, Quote, QuoteItem, Workflow, WorkOrder
from app.orders.schemas import (
    ChecklistItemView,
    EventView,
    OrderCreate,
    OrderView,
    QuoteEdit,
    Transition,
    WorkflowInput,
)
from app.recurrence.models import MaintenanceReminder
from app.registry.models import CatalogItem, CatalogKind, Equipment
from app.registry.service import active_customer, get_equipment, get_record


def conflict(message: str) -> AppError:
    return AppError(409, "invalid_state", message)


def active_equipment(
    db: Session, company_id: UUID, customer_id: UUID, equipment_id: UUID
) -> Equipment:
    active_customer(db, company_id, customer_id)
    equipment = get_equipment(db, company_id, equipment_id, customer_id=customer_id)
    if equipment.archived_at is not None:
        raise conflict("Reative o equipamento antes de continuar.")
    return equipment


def set_workflow(flow: Workflow, data: WorkflowInput) -> None:
    flow.name = data.name
    flow.description = data.description
    flow.steps = [step.model_dump() for step in data.steps]


def apply_items(db: Session, quote: Quote, data: QuoteEdit) -> None:
    """Replace all draft lines atomically using independently rounded decimal subtotals."""
    if quote.status != "draft":
        raise conflict("Apenas rascunhos podem ser editados.")
    rows: list[QuoteItem] = []
    total = Decimal("0.00")
    for position, line in enumerate(data.items):
        catalog = get_record(db, CatalogItem, quote.company_id, line.catalog_id)
        if catalog.archived_at is not None:
            raise conflict("Selecione um item de catálogo ativo.")
        price = catalog.unit_price if line.unit_price is None else line.unit_price
        subtotal = (price * line.quantity).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        rows.append(
            QuoteItem(
                position=position,
                catalog_id=catalog.id,
                kind=catalog.kind.value,
                description=line.description or catalog.description or catalog.name,
                quantity=line.quantity,
                unit_price=price,
                subtotal=subtotal,
            )
        )
        total += subtotal
    quote.items.clear()
    db.flush()
    quote.items = rows
    quote.total = total
    quote.valid_until = data.valid_until


def open_order(order: WorkOrder) -> None:
    if order.status != "open":
        raise conflict("Esta ordem já foi encerrada.")


def add_event(
    db: Session,
    order: WorkOrder,
    actor: User,
    action: str,
    *,
    origin: int | None = None,
    destination: int | None = None,
    public: bool = False,
    public_note: str = "",
    internal_note: str = "",
    occurred_at: datetime | None = None,
) -> None:
    db.add(
        OrderEvent(
            order_id=order.id,
            actor_id=actor.id,
            actor_name=actor.name,
            action=action,
            from_step=origin,
            to_step=destination,
            public=public,
            public_note=public_note,
            internal_note=internal_note,
            created_at=occurred_at,
        )
    )


def create_order(
    db: Session,
    actor: User,
    data: OrderCreate,
    *,
    order_id: UUID | None = None,
    created_at: datetime | None = None,
) -> WorkOrder:
    """Validate tenant links and freeze the selected service and ordered workflow steps."""
    company_id = actor.company_id
    equipment = active_equipment(db, company_id, data.customer_id, data.equipment_id)
    flow = get_record(db, Workflow, company_id, data.workflow_id)
    service = get_record(db, CatalogItem, company_id, data.service_id)
    if flow.archived_at or service.archived_at or service.kind != CatalogKind.SERVICE:
        raise conflict("Selecione um fluxo e um serviço ativos.")
    if data.quote_id:
        quote = get_record(db, Quote, company_id, data.quote_id)
        if (quote.customer_id, quote.equipment_id) != (data.customer_id, data.equipment_id):
            raise conflict("O orçamento precisa pertencer ao cliente e equipamento selecionados.")
        if linked_order(db, quote) or successor(db, quote):
            raise conflict("O orçamento já está vinculado ou foi revisado.")
    order = WorkOrder(
        **data.model_dump(exclude={"checklist_template_id"}),
        company_id=company_id,
        customer_name=equipment.customer.name,
        equipment_name=f"{equipment.brand} {equipment.model}",
        service_name=service.name,
        workflow_name=flow.name,
        steps=[dict(step) for step in flow.steps],
        created_at=created_at,
    )
    if order_id is not None:
        order.id = order_id
    db.add(order)
    db.flush()
    checklists.select_template(db, order, data.checklist_template_id)
    add_event(db, order, actor, "created", destination=0, occurred_at=created_at)
    return order


def linked_order(db: Session, quote: Quote) -> WorkOrder | None:
    return db.scalar(
        select(WorkOrder).where(
            WorkOrder.company_id == quote.company_id, WorkOrder.quote_id == quote.id
        )
    )


def successor(db: Session, quote: Quote) -> UUID | None:
    return db.scalar(
        select(Quote.id).where(Quote.company_id == quote.company_id, Quote.previous_id == quote.id)
    )


def editable_quote_context(db: Session, quote: Quote) -> WorkOrder | None:
    order = linked_order(db, quote)
    if order:
        open_order(order)
    if successor(db, quote):
        raise conflict("Este orçamento já possui uma revisão.")
    return order


def record_decision(quote: Quote, status: str, *, actor: User | None) -> None:
    if quote.status != "sent" or quote.sent_at is None:
        raise conflict("A decisão exige uma versão enviada e ainda pendente.")
    quote.status = status
    quote.decision_at = datetime.now(UTC)
    quote.decision_source = "portal" if actor is None else "manual"
    quote.decision_by = actor.id if actor else None


def can_revise(quote: Quote, order: WorkOrder | None) -> bool:
    return quote.sent_at is not None and (
        not order or (order.status == "open" and not order.started_at)
    )


def revise(db: Session, quote: Quote, actor: User) -> Quote:
    """Fork the latest issued version and relink an eligible order in the same transaction."""
    order = editable_quote_context(db, quote)
    if not can_revise(quote, order):
        raise conflict("A revisão exige uma versão enviada e uma execução ainda não iniciada.")
    revision = Quote(
        company_id=quote.company_id,
        customer_id=quote.customer_id,
        equipment_id=quote.equipment_id,
        previous_id=quote.id,
        version=quote.version + 1,
        status="draft",
        total=quote.total,
        valid_until=quote.valid_until,
    )
    revision.items = [
        QuoteItem(
            position=row.position,
            catalog_id=row.catalog_id,
            kind=row.kind,
            description=row.description,
            quantity=row.quantity,
            unit_price=row.unit_price,
            subtotal=row.subtotal,
        )
        for row in quote.items
    ]
    db.add(revision)
    db.flush()
    if order:
        order.quote_id = revision.id
        add_event(
            db,
            order,
            actor,
            "quote_revised",
            internal_note=f"ORC-{quote.number} → ORC-{revision.number}",
        )
    return revision


def transition(db: Session, order: WorkOrder, actor: User, data: Transition) -> None:
    open_order(order)
    if data.from_step != order.current_step or data.to_step == order.current_step:
        raise conflict("Etapa de origem desatualizada ou destino igual à etapa atual.")
    if data.to_step >= len(order.steps):
        raise conflict("A etapa de destino precisa pertencer a esta OS.")
    if data.public and not all(order.steps[i]["public"] for i in (data.from_step, data.to_step)):
        raise conflict("Uma transição envolvendo uma etapa interna deve permanecer interna.")
    add_event(
        db,
        order,
        actor,
        "transition",
        origin=order.current_step,
        destination=data.to_step,
        public=data.public,
        public_note=data.public_note,
        internal_note=data.internal_note,
    )
    order.current_step = data.to_step


def require_approval(db: Session, order: WorkOrder) -> None:
    if (
        order.quote_id
        and get_record(db, Quote, order.company_id, order.quote_id).status != "approved"
    ):
        raise conflict("A execução e a finalização exigem orçamento aprovado.")


def close_order(
    db: Session,
    order: WorkOrder,
    actor: User,
    *,
    cancel_reason: str | None = None,
    closed_at: datetime | None = None,
) -> None:
    """Close once under the company lock, allowing safe retries of the same outcome."""
    target = "canceled" if cancel_reason is not None else "finished"
    if order.status == target:
        return
    open_order(order)
    if target == "finished":
        require_approval(db, order)
        checklists.require_complete(db, order)
    order.status = target
    order.closed_at = closed_at or datetime.now(UTC)
    add_event(db, order, actor, target, internal_note=cancel_reason or "", occurred_at=closed_at)
    reminder = db.scalar(
        select(MaintenanceReminder).where(
            MaintenanceReminder.company_id == order.company_id,
            MaintenanceReminder.generated_order_id == order.id,
        )
    )
    if reminder is not None:
        reminder.status = "completed" if target == "finished" else "canceled"
        reminder.resolved_at = order.closed_at


def detail(db: Session, order: WorkOrder) -> OrderView:
    view = OrderView.model_validate(order)
    items = list(db.scalars(checklists.items_for(order).order_by("position")))
    view.checklist_items = [ChecklistItemView.model_validate(item) for item in items]
    view.checklist_locked = any(item.touched_at is not None for item in items)
    if order.quote_id:
        view.quote_status = get_record(db, Quote, order.company_id, order.quote_id).status  # type: ignore[assignment]
    events = db.scalars(
        select(OrderEvent).where(OrderEvent.order_id == order.id).order_by(OrderEvent.id)
    )
    view.events = [EventView.model_validate(event) for event in events]
    return view
