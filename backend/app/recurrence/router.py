from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select

from app.auth.dependencies import Database, Identity, authorize, private_response
from app.auth.models import Company
from app.auth.permissions import Permission
from app.auth.service import lock_company
from app.orders.models import WorkOrder
from app.orders.schemas import OrderView
from app.orders.service import detail
from app.recurrence import service
from app.recurrence.dashboard import dashboard, period_dates
from app.recurrence.models import FiscalSimulation, MaintenanceReminder, NotificationLog
from app.recurrence.schemas import (
    Channel,
    ConvertReminder,
    DashboardView,
    FiscalInput,
    FiscalView,
    InactivityRow,
    InactivitySettings,
    InactivityStatus,
    ManualReminder,
    MessageInput,
    NotificationKind,
    NotificationView,
    OrderReminders,
    Period,
    ReminderDetail,
    ReminderFields,
    ReminderStatus,
    ReminderView,
    Window,
)
from app.registry.schemas import Page
from app.registry.service import get_record, paginate

router = APIRouter(tags=["recurrence"], dependencies=[Depends(private_response)])
Read = Annotated[Identity, Depends(authorize(Permission.RECURRENCE_MANAGE))]
Write = Annotated[Identity, Depends(authorize(Permission.RECURRENCE_MANAGE, mutation=True))]
Configure = Annotated[Identity, Depends(authorize(Permission.RECURRENCE_SETTINGS, mutation=True))]
DashboardRead = Annotated[Identity, Depends(authorize(Permission.DASHBOARD_READ))]
NotificationRead = Annotated[Identity, Depends(authorize(Permission.NOTIFICATION_MANAGE))]
NotificationWrite = Annotated[
    Identity, Depends(authorize(Permission.NOTIFICATION_MANAGE, mutation=True))
]
FiscalRead = Annotated[Identity, Depends(authorize(Permission.FISCAL_SIMULATE))]
FiscalWrite = Annotated[Identity, Depends(authorize(Permission.FISCAL_SIMULATE, mutation=True))]
PageNumber = Annotated[int, Query(ge=1, le=100000)]


@router.get("/dashboard")
def indicators(
    db: Database,
    actor: DashboardRead,
    period: Period = "month",
    start: date | None = None,
    end: date | None = None,
) -> DashboardView:
    today = service.local_today()
    first, last = period_dates(period, today, start, end)
    return dashboard(db, actor.user.company_id, first, last, today)


@router.get("/recurrence")
def reminders(
    db: Database,
    actor: Read,
    window: Window = "30",
    status: ReminderStatus | None = None,
    page: PageNumber = 1,
) -> Page[ReminderView]:
    query = select(MaintenanceReminder).where(
        MaintenanceReminder.company_id == actor.user.company_id,
        service.window_filter(window, service.local_today()),
    )
    if status is not None:
        query = query.where(MaintenanceReminder.status == status)
    return paginate(
        db,
        query.order_by(MaintenanceReminder.due_date, MaintenanceReminder.id),
        page,
        25,
        ReminderView,
    )


@router.post("/recurrence", status_code=201, response_model=ReminderView)
def schedule_manual(db: Database, actor: Write, data: ManualReminder) -> MaintenanceReminder:
    lock_company(db, actor, Permission.RECURRENCE_MANAGE)
    reminder = service.schedule(db, actor.user, data, data.customer_id, data.equipment_id)
    db.commit()
    return reminder


@router.get("/recurrence/settings", response_model=InactivitySettings)
def read_settings(db: Database, actor: Read) -> Company:
    return db.scalars(select(Company).where(Company.id == actor.user.company_id)).one()


@router.put("/recurrence/settings", response_model=InactivitySettings)
def update_settings(db: Database, actor: Configure, data: InactivitySettings) -> Company:
    company = lock_company(db, actor, Permission.RECURRENCE_SETTINGS)
    company.inactivity_days = data.inactivity_days
    db.commit()
    return company


@router.get("/recurrence/inactivity")
def inactivity(
    db: Database,
    actor: Read,
    status: InactivityStatus = "inactive",
    page: PageNumber = 1,
) -> Page[InactivityRow]:
    company = read_settings(db, actor)
    return service.inactivity(db, company.id, company.inactivity_days, status, page)


@router.get("/recurrence/{reminder_id}")
def reminder_detail(reminder_id: UUID, db: Database, actor: Read) -> ReminderDetail:
    return service.reminder_detail(db, service.get_reminder(db, actor.user.company_id, reminder_id))


@router.post("/recurrence/{reminder_id}/convert")
def convert(reminder_id: UUID, db: Database, actor: Write, data: ConvertReminder) -> OrderView:
    company = lock_company(db, actor, Permission.RECURRENCE_MANAGE)
    reminder = service.get_reminder(db, company.id, reminder_id)
    order = service.convert(db, actor.user, reminder, data)
    db.commit()
    return detail(db, order)


@router.post("/recurrence/{reminder_id}/cancel", response_model=ReminderView)
def cancel(reminder_id: UUID, db: Database, actor: Write) -> MaintenanceReminder:
    company = lock_company(db, actor, Permission.RECURRENCE_MANAGE)
    reminder = service.get_reminder(db, company.id, reminder_id)
    service.cancel(reminder)
    db.commit()
    return reminder


@router.get("/orders/{order_id}/recurrence")
def order_reminders(order_id: UUID, db: Database, actor: Read) -> OrderReminders:
    order = get_record(db, WorkOrder, actor.user.company_id, order_id)
    rows = db.scalars(
        select(MaintenanceReminder).where(
            MaintenanceReminder.company_id == order.company_id,
            or_(
                MaintenanceReminder.source_order_id == order.id,
                MaintenanceReminder.generated_order_id == order.id,
            ),
        )
    )
    origin, next_reminder = None, None
    for row in rows:
        if row.generated_order_id == order.id:
            origin = ReminderView.model_validate(row)
        else:
            next_reminder = ReminderView.model_validate(row)
    return OrderReminders(origin=origin, next=next_reminder, service_amount=order.service_amount)


@router.post("/orders/{order_id}/recurrence", status_code=201, response_model=ReminderView)
def schedule_next(
    order_id: UUID, db: Database, actor: Write, data: ReminderFields
) -> MaintenanceReminder:
    company = lock_company(db, actor, Permission.RECURRENCE_MANAGE)
    order = get_record(db, WorkOrder, company.id, order_id)
    reminder = service.schedule(
        db, actor.user, data, order.customer_id, order.equipment_id, source=order
    )
    db.commit()
    return reminder


@router.get("/notifications")
def notifications(
    db: Database,
    actor: NotificationRead,
    page: PageNumber = 1,
    kind: NotificationKind | None = None,
    channel: Channel | None = None,
    order_id: UUID | None = None,
    reminder_id: UUID | None = None,
) -> Page[NotificationView]:
    query = select(NotificationLog).where(NotificationLog.company_id == actor.user.company_id)
    for column, value in (
        (NotificationLog.kind, kind),
        (NotificationLog.channel, channel),
        (NotificationLog.order_id, order_id),
        (NotificationLog.reminder_id, reminder_id),
    ):
        if value is not None:
            query = query.where(column == value)
    return paginate(
        db,
        query.order_by(NotificationLog.created_at.desc(), NotificationLog.id.desc()),
        page,
        25,
        NotificationView,
    )


@router.post("/orders/{order_id}/notifications", status_code=201, response_model=NotificationView)
def notify_order(
    order_id: UUID, db: Database, actor: NotificationWrite, data: MessageInput
) -> NotificationLog:
    company = lock_company(db, actor, Permission.NOTIFICATION_MANAGE)
    order = get_record(db, WorkOrder, company.id, order_id)
    message = service.message_for_order(actor.user, order, data.channel)
    db.add(message)
    db.commit()
    return message


@router.post(
    "/recurrence/{reminder_id}/notifications", status_code=201, response_model=NotificationView
)
def notify_reminder(
    reminder_id: UUID, db: Database, actor: NotificationWrite, data: MessageInput
) -> NotificationLog:
    company = lock_company(db, actor, Permission.NOTIFICATION_MANAGE)
    reminder = service.get_reminder(db, company.id, reminder_id)
    message = service.message_for_reminder(actor.user, reminder, data.channel)
    db.add(message)
    db.commit()
    return message


@router.get("/orders/{order_id}/fiscal", response_model=FiscalView | None)
def fiscal(order_id: UUID, db: Database, actor: FiscalRead) -> FiscalSimulation | None:
    order = get_record(db, WorkOrder, actor.user.company_id, order_id)
    return db.scalar(
        select(FiscalSimulation).where(
            FiscalSimulation.company_id == order.company_id, FiscalSimulation.order_id == order.id
        )
    )


@router.post("/orders/{order_id}/fiscal", response_model=FiscalView)
def issue_fiscal(
    order_id: UUID,
    db: Database,
    actor: FiscalWrite,
    data: FiscalInput,
) -> FiscalSimulation:
    company = lock_company(db, actor, Permission.FISCAL_SIMULATE)
    order = get_record(db, WorkOrder, company.id, order_id)
    simulation = service.simulate_fiscal(db, actor.user, order, data.kind)
    db.commit()
    return simulation
