from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from app.auth.schemas import InputModel
from app.orders.schemas import OrderSetup, OrderStatus, Text, View

ReminderStatus = Literal["scheduled", "converted", "completed", "canceled"]
Window = Literal["7", "30", "90", "overdue", "all"]
InactivityStatus = Literal["inactive", "no_history"]
Period = Literal["month", "30", "90", "custom"]
Channel = Literal["whatsapp", "email"]
FiscalKind = Literal["nfe", "nfse"]
NotificationKind = Literal["update", "reminder"]
InactiveDays = Annotated[int, Field(ge=1, le=3650)]


class ReminderFields(InputModel):
    due_date: Annotated[date, Field(ge=date(1900, 1, 1), le=date(9998, 12, 31))]
    interval_days: Annotated[int, Field(ge=1, le=3650)] | None = None
    estimated_amount: Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)] | None = None
    note: Text = ""
    service_id: UUID


class ManualReminder(ReminderFields):
    customer_id: UUID
    equipment_id: UUID


class ConvertReminder(OrderSetup):
    pass


class OrderReference(View):
    id: UUID
    number: int
    status: OrderStatus


class ReminderView(View):
    id: UUID
    customer_id: UUID
    equipment_id: UUID
    service_id: UUID
    customer_name: str
    equipment_name: str
    service_name: str
    source_order_id: UUID | None
    generated_order_id: UUID | None
    due_date: date
    interval_days: int | None
    estimated_amount: Decimal | None
    note: str
    status: ReminderStatus
    created_at: datetime
    resolved_at: datetime | None


class ReminderDetail(ReminderView):
    source_order: OrderReference | None = None
    generated_order: OrderReference | None = None


class OrderReminders(View):
    origin: ReminderView | None
    next: ReminderView | None
    service_amount: Decimal | None


class InactivitySettings(InputModel):
    inactivity_days: InactiveDays


class InactivityRow(View):
    id: UUID
    name: str
    last_finished_on: date | None


class MessageInput(InputModel):
    channel: Channel


class NotificationView(View):
    id: UUID
    order_id: UUID | None
    reminder_id: UUID | None
    kind: NotificationKind
    channel: Channel
    subject: str
    content: str
    status: Literal["SIMULADO"]
    actor_name: str
    created_at: datetime


class FiscalInput(InputModel):
    kind: FiscalKind


class FiscalView(FiscalInput, View):
    id: UUID
    order_id: UUID
    reference: str
    actor_name: str
    created_at: datetime


class Revenue(View):
    amount: Decimal
    finished_count: int
    unpriced_count: int
    average_ticket: Decimal | None


class MonthRevenue(View):
    month: date
    amount: Decimal


class TopService(View):
    name: str
    count: int
    amount: Decimal


class OpenStage(View):
    name: str
    count: int


class Forecast(View):
    start: date
    end: date
    count: int
    estimated_amount: Decimal
    unpriced_count: int
    overdue_count: int


class DashboardView(View):
    start: date
    end: date
    revenue: Revenue
    top_services: list[TopService]
    monthly: list[MonthRevenue]
    open_count: int
    open_stages: list[OpenStage]
    statuses: dict[OrderStatus, int]
    forecast: Forecast
