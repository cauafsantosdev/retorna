from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

import sqlalchemy as sa
from sqlalchemy.orm import Session

from app.auth.models import User
from app.errors import AppError
from app.orders.models import WorkOrder
from app.orders.schemas import OrderCreate
from app.orders.service import active_equipment, conflict, create_order
from app.recurrence.models import FiscalSimulation, MaintenanceReminder, NotificationLog
from app.recurrence.schemas import (
    Channel,
    ConvertReminder,
    FiscalKind,
    InactivityRow,
    InactivityStatus,
    OrderReference,
    ReminderDetail,
    ReminderFields,
    Window,
)
from app.registry.models import CatalogItem, CatalogKind, Customer
from app.registry.schemas import Page
from app.registry.service import get_record

LOCAL_ZONE = ZoneInfo("America/Sao_Paulo")


def local_today() -> date:
    return datetime.now(LOCAL_ZONE).date()


def local_midnight(day: date) -> datetime:
    return datetime.combine(day, time.min, LOCAL_ZONE).astimezone(UTC)


def get_reminder(db: Session, company_id: UUID, reminder_id: UUID) -> MaintenanceReminder:
    reminder = db.scalar(
        sa.select(MaintenanceReminder).where(
            MaintenanceReminder.company_id == company_id, MaintenanceReminder.id == reminder_id
        )
    )
    if reminder is None:
        raise AppError(404, "not_found", "Retorno não encontrado.")
    return reminder


def window_filter(window: Window, today: date) -> sa.ColumnElement[bool]:
    due = MaintenanceReminder.due_date
    if window == "all":
        return sa.true()
    if window == "overdue":
        return sa.and_(due < today, MaintenanceReminder.status == "scheduled")
    return due.between(today, today + timedelta(days=int(window) - 1))


def schedule(
    db: Session,
    actor: User,
    data: ReminderFields,
    customer_id: UUID,
    equipment_id: UUID,
    *,
    source: WorkOrder | None = None,
    reminder_id: UUID | None = None,
) -> MaintenanceReminder:
    """Validate active registry links and preserve labels for the maintenance history."""
    if source is not None:
        if source.status != "finished":
            raise conflict("Finalize a OS antes de programar a próxima manutenção.")
        existing = db.scalar(
            sa.select(MaintenanceReminder.id).where(
                MaintenanceReminder.company_id == actor.company_id,
                MaintenanceReminder.source_order_id == source.id,
            )
        )
        if existing is not None:
            raise conflict("Esta OS já tem um retorno vinculado. Consulte o histórico.")
    equipment = active_equipment(db, actor.company_id, customer_id, equipment_id)
    service = get_record(db, CatalogItem, actor.company_id, data.service_id)
    if service.kind != CatalogKind.SERVICE or service.archived_at is not None:
        raise conflict("Selecione um serviço ativo.")
    reminder = MaintenanceReminder(
        id=reminder_id or uuid4(),
        company_id=actor.company_id,
        customer_id=customer_id,
        equipment_id=equipment_id,
        service_id=service.id,
        customer_name=equipment.customer.name,
        equipment_name=f"{equipment.brand} {equipment.model}",
        service_name=service.name,
        source_order_id=source.id if source else None,
        due_date=data.due_date,
        interval_days=data.interval_days,
        estimated_amount=data.estimated_amount,
        note=data.note,
        created_by=actor.id,
    )
    db.add(reminder)
    db.flush()
    return reminder


def convert(
    db: Session, actor: User, reminder: MaintenanceReminder, data: ConvertReminder
) -> WorkOrder:
    """Create at most one new order per reminder under the company write lock."""
    if reminder.generated_order_id is not None:
        return get_record(db, WorkOrder, reminder.company_id, reminder.generated_order_id)
    if reminder.status != "scheduled":
        raise conflict("Apenas retornos agendados podem gerar uma nova OS.")
    order = create_order(
        db,
        actor,
        OrderCreate(
            **data.model_dump(),
            customer_id=reminder.customer_id,
            equipment_id=reminder.equipment_id,
            service_id=reminder.service_id,
        ),
    )
    reminder.generated_order_id = order.id
    reminder.status = "converted"
    return order


def cancel(reminder: MaintenanceReminder) -> None:
    if reminder.status == "canceled":
        return
    if reminder.status != "scheduled":
        raise conflict("Apenas retornos agendados podem ser cancelados na agenda.")
    reminder.status = "canceled"
    reminder.resolved_at = datetime.now(UTC)


def reminder_detail(db: Session, reminder: MaintenanceReminder) -> ReminderDetail:
    view = ReminderDetail.model_validate(reminder)
    ids = [id_ for id_ in (reminder.source_order_id, reminder.generated_order_id) if id_]
    orders = db.scalars(
        sa.select(WorkOrder).where(
            WorkOrder.company_id == reminder.company_id, WorkOrder.id.in_(ids)
        )
    )
    references = {order.id: OrderReference.model_validate(order) for order in orders}
    if reminder.source_order_id is not None:
        view.source_order = references.get(reminder.source_order_id)
    if reminder.generated_order_id is not None:
        view.generated_order = references.get(reminder.generated_order_id)
    return view


def inactivity(
    db: Session, company_id: UUID, threshold: int, state: InactivityStatus, page: int
) -> Page[InactivityRow]:
    """Derive last service by customer from closed orders, including services without prices."""
    last_orders = (
        sa.select(
            WorkOrder.customer_id.label("customer_id"),
            sa.func.max(WorkOrder.closed_at).label("last_closed"),
        )
        .where(WorkOrder.company_id == company_id, WorkOrder.status == "finished")
        .group_by(WorkOrder.customer_id)
        .subquery()
    )
    condition = (
        last_orders.c.last_closed.is_(None)
        if state == "no_history"
        else last_orders.c.last_closed
        < local_midnight(local_today() - timedelta(days=threshold - 1))
    )
    query = (
        sa.select(
            Customer.id,
            Customer.name,
            sa.cast(sa.func.timezone(LOCAL_ZONE.key, last_orders.c.last_closed), sa.Date).label(
                "last_finished_on"
            ),
        )
        .outerjoin(last_orders, last_orders.c.customer_id == Customer.id)
        .where(Customer.company_id == company_id, Customer.archived_at.is_(None), condition)
    )
    total = db.scalar(sa.select(sa.func.count()).select_from(query.subquery())) or 0
    rows = db.execute(
        query.order_by(last_orders.c.last_closed, Customer.name, Customer.id)
        .offset((page - 1) * 25)
        .limit(25)
    )
    return Page(
        items=[InactivityRow.model_validate(row) for row in rows],
        page=page,
        page_size=25,
        total=total,
    )


def message_for_order(actor: User, order: WorkOrder, channel: Channel) -> NotificationLog:
    status = {"open": "aberta", "finished": "finalizada", "canceled": "cancelada"}[order.status]
    return NotificationLog(
        company_id=actor.company_id,
        order_id=order.id,
        kind="update",
        channel=channel,
        subject=f"Atualização da OS-{order.number}",
        content=f"Olá! A ordem OS-{order.number} está {status}. Consulte a empresa para detalhes.",
        actor_id=actor.id,
        actor_name=actor.name,
    )


def message_for_reminder(
    actor: User, reminder: MaintenanceReminder, channel: Channel
) -> NotificationLog:
    if reminder.status != "scheduled":
        raise conflict("O lembrete exige um retorno agendado.")
    return NotificationLog(
        company_id=actor.company_id,
        reminder_id=reminder.id,
        kind="reminder",
        channel=channel,
        subject="Lembrete de manutenção",
        content=(
            f"Olá! Sua próxima manutenção está prevista para {reminder.due_date:%d/%m/%Y}. "
            "Entre em contato com a empresa para confirmar."
        ),
        actor_id=actor.id,
        actor_name=actor.name,
    )


def simulate_fiscal(
    db: Session, actor: User, order: WorkOrder, kind: FiscalKind
) -> FiscalSimulation:
    """Return the original simulation on retries and keep a single record per order."""
    if order.status != "finished":
        raise conflict("A simulação fiscal exige uma OS finalizada.")
    existing = db.scalar(
        sa.select(FiscalSimulation).where(
            FiscalSimulation.company_id == actor.company_id, FiscalSimulation.order_id == order.id
        )
    )
    if existing is not None:
        if existing.kind != kind:
            raise conflict("Já existe uma simulação fiscal de outro tipo para esta OS.")
        return existing
    simulation = FiscalSimulation(
        company_id=actor.company_id,
        order_id=order.id,
        kind=kind,
        reference=f"SIMULACAO-{uuid4().hex.upper()}",
        actor_id=actor.id,
        actor_name=actor.name,
    )
    db.add(simulation)
    return simulation
