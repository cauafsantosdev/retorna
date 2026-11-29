from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import String, cast, or_, select
from sqlalchemy.orm import aliased

from app.auth.dependencies import Database, Identity, authorize, ensure_permission, private_response
from app.auth.permissions import Permission
from app.auth.service import lock_company
from app.errors import AppError
from app.orders import checklists, service
from app.orders.models import ChecklistTemplate, OrderChecklistItem, Quote, Workflow, WorkOrder
from app.orders.schemas import (
    Cancellation,
    ChecklistSelection,
    ChecklistTemplateInput,
    ChecklistTemplateView,
    ChecklistVerification,
    Decision,
    OrderCreate,
    OrderNotes,
    OrderStatus,
    OrderSummary,
    OrderView,
    QuoteCreate,
    QuoteDetail,
    QuoteEdit,
    QuoteStatus,
    QuoteSummary,
    QuoteView,
    Transition,
    WorkflowInput,
    WorkflowView,
)
from app.registry.models import Customer
from app.registry.schemas import CustomerSummary, Page, StatusInput
from app.registry.service import get_record, paginate

router = APIRouter(tags=["operations"], dependencies=[Depends(private_response)])

FlowRead = Annotated[Identity, Depends(authorize(Permission.FLOW_READ))]
FlowWrite = Annotated[Identity, Depends(authorize(Permission.FLOW_WRITE, mutation=True))]
QuoteRead = Annotated[Identity, Depends(authorize(Permission.QUOTE_WRITE))]
QuoteWrite = Annotated[Identity, Depends(authorize(Permission.QUOTE_WRITE, mutation=True))]
OrderRead = Annotated[Identity, Depends(authorize(Permission.ORDER_READ))]
OrderCreateActor = Annotated[Identity, Depends(authorize(Permission.ORDER_CREATE, mutation=True))]
Operate = Annotated[Identity, Depends(authorize(Permission.ORDER_OPERATE, mutation=True))]
CancelActor = Annotated[Identity, Depends(authorize(Permission.ORDER_CANCEL, mutation=True))]
PageNumber = Annotated[int, Query(ge=1, le=100000)]
ChecklistRead = Annotated[Identity, Depends(authorize(Permission.ORDER_CREATE))]
ChecklistAdmin = Annotated[Identity, Depends(authorize(Permission.CHECKLIST_MANAGE, mutation=True))]


@router.get("/checklist-templates", response_model=list[ChecklistTemplateView])
def checklist_templates(
    db: Database, actor: ChecklistRead, service_id: UUID | None = None, archived: bool = False
) -> list[ChecklistTemplate]:
    if archived:
        ensure_permission(actor, Permission.CHECKLIST_MANAGE)
    query = select(ChecklistTemplate).where(ChecklistTemplate.company_id == actor.user.company_id)
    query = query.where(
        ChecklistTemplate.archived_at.is_not(None)
        if archived
        else ChecklistTemplate.archived_at.is_(None)
    )
    if service_id is not None:
        query = query.where(ChecklistTemplate.service_id == service_id)
    return list(db.scalars(query.order_by(ChecklistTemplate.name, ChecklistTemplate.id)))


@router.post("/checklist-templates", response_model=ChecklistTemplateView, status_code=201)
def create_checklist(
    db: Database, actor: ChecklistAdmin, data: ChecklistTemplateInput
) -> ChecklistTemplate:
    company = lock_company(db, actor, Permission.CHECKLIST_MANAGE)
    template = ChecklistTemplate(company_id=company.id)
    checklists.set_template(db, template, data)
    db.add(template)
    db.commit()
    return template


@router.put("/checklist-templates/{template_id}", response_model=ChecklistTemplateView)
def edit_checklist(
    template_id: UUID, db: Database, actor: ChecklistAdmin, data: ChecklistTemplateInput
) -> ChecklistTemplate:
    company = lock_company(db, actor, Permission.CHECKLIST_MANAGE)
    template = get_record(db, ChecklistTemplate, company.id, template_id)
    checklists.set_template(db, template, data)
    db.commit()
    return template


@router.put("/checklist-templates/{template_id}/status", response_model=ChecklistTemplateView)
def archive_checklist(
    template_id: UUID, db: Database, actor: ChecklistAdmin, data: StatusInput
) -> ChecklistTemplate:
    company = lock_company(db, actor, Permission.CHECKLIST_MANAGE)
    template = get_record(db, ChecklistTemplate, company.id, template_id)
    if not data.archived:
        checklists.validate_service(db, company.id, template.service_id)
    template.archived_at = datetime.now(UTC) if data.archived else None
    db.commit()
    return template


@router.get("/workflows", response_model=list[WorkflowView])
def workflows(db: Database, actor: FlowRead, archived: bool = False) -> list[Workflow]:
    query = select(Workflow).where(Workflow.company_id == actor.user.company_id)
    query = query.where(
        Workflow.archived_at.is_not(None) if archived else Workflow.archived_at.is_(None)
    )
    return list(db.scalars(query.order_by(Workflow.name, Workflow.id)))


@router.post("/workflows", response_model=WorkflowView, status_code=201)
def create_flow(db: Database, actor: FlowWrite, data: WorkflowInput) -> Workflow:
    company = lock_company(db, actor, Permission.FLOW_WRITE)
    flow = Workflow(company_id=company.id)
    service.set_workflow(flow, data)
    db.add(flow)
    db.commit()
    return flow


@router.put("/workflows/{flow_id}", response_model=WorkflowView)
def edit_flow(flow_id: UUID, db: Database, actor: FlowWrite, data: WorkflowInput) -> Workflow:
    company = lock_company(db, actor, Permission.FLOW_WRITE)
    flow = get_record(db, Workflow, company.id, flow_id)
    service.set_workflow(flow, data)
    db.commit()
    return flow


@router.put("/workflows/{flow_id}/status", response_model=WorkflowView)
def archive_flow(flow_id: UUID, db: Database, actor: FlowWrite, data: StatusInput) -> Workflow:
    company = lock_company(db, actor, Permission.FLOW_WRITE)
    flow = get_record(db, Workflow, company.id, flow_id)
    flow.archived_at = datetime.now(UTC) if data.archived else None
    db.commit()
    return flow


@router.get("/quotes")
def quotes(
    db: Database,
    actor: QuoteRead,
    customer_id: UUID | None = None,
    equipment_id: UUID | None = None,
    status: QuoteStatus | None = None,
    available: bool = False,
    page: PageNumber = 1,
) -> Page[QuoteSummary]:
    query = select(Quote).where(Quote.company_id == actor.user.company_id)
    if available:
        revision = aliased(Quote)
        query = query.where(
            ~select(revision.id).where(revision.previous_id == Quote.id).exists(),
            ~select(WorkOrder.id).where(WorkOrder.quote_id == Quote.id).exists(),
        )
    if customer_id:
        query = query.where(Quote.customer_id == customer_id)
    if equipment_id:
        query = query.where(Quote.equipment_id == equipment_id)
    if status:
        query = query.where(Quote.status == status)
    return paginate(db, query.order_by(Quote.number.desc()), page, 25, QuoteSummary)


@router.get("/quotes/{quote_id}")
def quote_detail(quote_id: UUID, db: Database, actor: QuoteRead) -> QuoteDetail:
    quote = get_record(db, Quote, actor.user.company_id, quote_id)
    order = service.linked_order(db, quote)
    successor_id = service.successor(db, quote)
    return QuoteDetail.model_validate(
        {
            **QuoteView.model_validate(quote).model_dump(),
            "successor_id": successor_id,
            "can_revise": successor_id is None and service.can_revise(quote, order),
            "order_id": order.id if order else None,
            "order_status": order.status if order else None,
        }
    )


@router.post("/quotes", response_model=QuoteView, status_code=201)
def create_quote(db: Database, actor: QuoteWrite, data: QuoteCreate) -> Quote:
    company = lock_company(db, actor, Permission.QUOTE_WRITE)
    service.active_equipment(db, company.id, data.customer_id, data.equipment_id)
    quote = Quote(
        company_id=company.id,
        customer_id=data.customer_id,
        equipment_id=data.equipment_id,
        status="draft",
        total=0,
    )
    service.apply_items(db, quote, data)
    db.add(quote)
    db.commit()
    return quote


def quote_for_write(db: Database, actor: Identity, quote_id: UUID) -> Quote:
    company = lock_company(db, actor, Permission.QUOTE_WRITE)
    quote = get_record(db, Quote, company.id, quote_id)
    service.editable_quote_context(db, quote)
    return quote


@router.put("/quotes/{quote_id}", response_model=QuoteView)
def update_quote(quote_id: UUID, db: Database, actor: QuoteWrite, data: QuoteEdit) -> Quote:
    quote = quote_for_write(db, actor, quote_id)
    service.apply_items(db, quote, data)
    db.commit()
    return quote


@router.post("/quotes/{quote_id}/send", response_model=QuoteView)
def send_quote(quote_id: UUID, db: Database, actor: QuoteWrite) -> Quote:
    quote = quote_for_write(db, actor, quote_id)
    if quote.status != "draft":
        raise service.conflict("Somente rascunhos podem ser enviados.")
    quote.status = "sent"
    quote.sent_at = datetime.now(UTC)
    db.commit()
    return quote


@router.post("/quotes/{quote_id}/decision", response_model=QuoteView)
def manual_decision(quote_id: UUID, db: Database, actor: QuoteWrite, data: Decision) -> Quote:
    quote = quote_for_write(db, actor, quote_id)
    if quote.status != "sent":
        raise service.conflict("A decisão exige uma versão enviada e ainda pendente.")
    quote.status = data.status
    quote.decision_at = datetime.now(UTC)
    quote.decision_source = "manual"
    quote.decision_by = actor.user.id
    db.commit()
    return quote


@router.post("/quotes/{quote_id}/revise", response_model=QuoteView, status_code=201)
def revise_quote(quote_id: UUID, db: Database, actor: QuoteWrite) -> Quote:
    company = lock_company(db, actor, Permission.QUOTE_WRITE)
    quote = get_record(db, Quote, company.id, quote_id)
    revision = service.revise(db, quote, actor.user)
    db.commit()
    return revision


@router.get("/orders")
def orders(
    db: Database,
    actor: OrderRead,
    page: PageNumber = 1,
    q: Annotated[str, Query(max_length=120)] = "",
    status: OrderStatus | None = None,
    customer_id: UUID | None = None,
    equipment_id: UUID | None = None,
) -> Page[OrderSummary]:
    query = select(WorkOrder).where(WorkOrder.company_id == actor.user.company_id)
    if status:
        query = query.where(WorkOrder.status == status)
    if customer_id:
        query = query.where(WorkOrder.customer_id == customer_id)
    if equipment_id:
        query = query.where(WorkOrder.equipment_id == equipment_id)
    if q.strip():
        query = query.where(
            or_(
                WorkOrder.customer_name.icontains(q.strip(), autoescape=True),
                WorkOrder.equipment_name.icontains(q.strip(), autoescape=True),
                WorkOrder.service_name.icontains(q.strip(), autoescape=True),
                cast(WorkOrder.number, String) == q.strip().upper().removeprefix("OS-"),
            )
        )
    return paginate(db, query.order_by(WorkOrder.number.desc()), page, 25, OrderSummary)


@router.get("/orders/customers", response_model=list[CustomerSummary])
def order_customers(db: Database, actor: OrderRead) -> list[Customer]:
    company_id = actor.user.company_id
    query = select(Customer).where(
        Customer.company_id == company_id,
        Customer.id.in_(select(WorkOrder.customer_id).where(WorkOrder.company_id == company_id)),
    )
    return list(db.scalars(query.order_by(Customer.name, Customer.id)))


@router.get("/orders/{order_id}")
def order_detail(order_id: UUID, db: Database, actor: OrderRead) -> OrderView:
    return service.detail(db, get_record(db, WorkOrder, actor.user.company_id, order_id))


@router.post("/orders", status_code=201)
def create_order(db: Database, actor: OrderCreateActor, data: OrderCreate) -> OrderView:
    lock_company(db, actor, Permission.ORDER_CREATE)
    order = service.create_order(db, actor.user, data)
    db.commit()
    return service.detail(db, order)


def operational_order(db: Database, actor: Identity, order_id: UUID) -> WorkOrder:
    company = lock_company(db, actor, Permission.ORDER_OPERATE)
    return get_record(db, WorkOrder, company.id, order_id)


@router.put("/orders/{order_id}/checklist")
def choose_checklist(
    order_id: UUID, db: Database, actor: OrderCreateActor, data: ChecklistSelection
) -> OrderView:
    company = lock_company(db, actor, Permission.ORDER_CREATE)
    order = get_record(db, WorkOrder, company.id, order_id)
    service.open_order(order)
    checklists.select_template(db, order, data.checklist_template_id)
    db.commit()
    return service.detail(db, order)


@router.put("/orders/{order_id}/checklist/{item_id}")
def verify_checklist_item(
    order_id: UUID, item_id: UUID, db: Database, actor: Operate, data: ChecklistVerification
) -> OrderView:
    order = operational_order(db, actor, order_id)
    service.open_order(order)
    item = db.scalar(checklists.items_for(order).where(OrderChecklistItem.id == item_id))
    if item is None:
        raise AppError(404, "not_found", "Item de checklist não encontrado.")
    checklists.verify(item, actor.user, data)
    db.commit()
    return service.detail(db, order)


@router.put("/orders/{order_id}/notes")
def update_notes(order_id: UUID, db: Database, actor: Operate, data: OrderNotes) -> OrderView:
    order = operational_order(db, actor, order_id)
    service.open_order(order)
    for key, value in data.model_dump().items():
        setattr(order, key, value)
    service.add_event(db, order, actor.user, "notes_updated")
    db.commit()
    return service.detail(db, order)


@router.post("/orders/{order_id}/transition")
def move(order_id: UUID, db: Database, actor: Operate, data: Transition) -> OrderView:
    order = operational_order(db, actor, order_id)
    service.transition(db, order, actor.user, data)
    db.commit()
    return service.detail(db, order)


@router.post("/orders/{order_id}/start")
def start(order_id: UUID, db: Database, actor: Operate) -> OrderView:
    order = operational_order(db, actor, order_id)
    service.open_order(order)
    service.require_approval(db, order)
    if order.started_at is None:
        order.started_at = datetime.now(UTC)
        service.add_event(db, order, actor.user, "started")
    db.commit()
    return service.detail(db, order)


@router.post("/orders/{order_id}/finish")
def finish(order_id: UUID, db: Database, actor: Operate) -> OrderView:
    order = operational_order(db, actor, order_id)
    service.close_order(db, order, actor.user)
    db.commit()
    return service.detail(db, order)


@router.post("/orders/{order_id}/cancel")
def cancel(order_id: UUID, db: Database, actor: CancelActor, data: Cancellation) -> OrderView:
    company = lock_company(db, actor, Permission.ORDER_CANCEL)
    order = get_record(db, WorkOrder, company.id, order_id)
    service.close_order(db, order, actor.user, cancel_reason=data.reason)
    db.commit()
    return service.detail(db, order)
