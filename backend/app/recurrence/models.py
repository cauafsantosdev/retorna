from datetime import date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.orders.models import equipment_fk


def order_context_fk(column: str) -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint(
        ["company_id", "customer_id", "equipment_id", column],
        [
            "work_orders.company_id",
            "work_orders.customer_id",
            "work_orders.equipment_id",
            "work_orders.id",
        ],
    )


class MaintenanceReminder(Base):
    __tablename__ = "maintenance_reminders"
    __table_args__ = (
        equipment_fk(),
        order_context_fk("source_order_id"),
        order_context_fk("generated_order_id"),
        sa.ForeignKeyConstraint(
            ["company_id", "service_id"], ["catalog_items.company_id", "catalog_items.id"]
        ),
        sa.UniqueConstraint("company_id", "id"),
        sa.CheckConstraint("interval_days BETWEEN 1 AND 3650"),
        sa.CheckConstraint("estimated_amount >= 0"),
        sa.CheckConstraint(
            "source_order_id IS NULL OR generated_order_id IS NULL "
            "OR source_order_id <> generated_order_id"
        ),
        sa.CheckConstraint(
            "(status = 'scheduled' AND generated_order_id IS NULL AND resolved_at IS NULL) OR "
            "(status = 'converted' AND generated_order_id IS NOT NULL AND resolved_at IS NULL) OR "
            "(status = 'completed' AND generated_order_id IS NOT NULL AND resolved_at IS NOT NULL) "
            "OR (status = 'canceled' AND resolved_at IS NOT NULL)"
        ),
        sa.Index("ix_reminders_company_due", "company_id", "due_date", "id"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    company_id: Mapped[UUID]
    customer_id: Mapped[UUID]
    equipment_id: Mapped[UUID]
    service_id: Mapped[UUID]
    customer_name: Mapped[str]
    equipment_name: Mapped[str]
    service_name: Mapped[str]
    source_order_id: Mapped[UUID | None] = mapped_column(unique=True)
    generated_order_id: Mapped[UUID | None] = mapped_column(unique=True)
    due_date: Mapped[date]
    interval_days: Mapped[int | None]
    estimated_amount: Mapped[Decimal | None] = mapped_column(sa.Numeric(12, 2))
    note: Mapped[str]
    status: Mapped[str] = mapped_column(default="scheduled")
    created_by: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now()
    )
    resolved_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))


class NotificationLog(Base):
    __tablename__ = "notification_logs"
    __table_args__ = (
        sa.ForeignKeyConstraint(
            ["company_id", "order_id"], ["work_orders.company_id", "work_orders.id"]
        ),
        sa.ForeignKeyConstraint(
            ["company_id", "reminder_id"],
            ["maintenance_reminders.company_id", "maintenance_reminders.id"],
        ),
        sa.CheckConstraint(
            "(kind = 'update' AND order_id IS NOT NULL AND reminder_id IS NULL) OR "
            "(kind = 'reminder' AND order_id IS NULL AND reminder_id IS NOT NULL)"
        ),
        sa.CheckConstraint("channel IN ('whatsapp', 'email')"),
        sa.CheckConstraint("status = 'SIMULADO'"),
        sa.Index("ix_notifications_company_created", "company_id", "created_at", "id"),
        sa.Index("ix_notifications_order", "order_id"),
        sa.Index("ix_notifications_reminder", "reminder_id"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    company_id: Mapped[UUID]
    order_id: Mapped[UUID | None]
    reminder_id: Mapped[UUID | None]
    kind: Mapped[str]
    channel: Mapped[str]
    subject: Mapped[str]
    content: Mapped[str]
    status: Mapped[str] = mapped_column(server_default="SIMULADO")
    actor_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id"))
    actor_name: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now()
    )


class FiscalSimulation(Base):
    __tablename__ = "fiscal_simulations"
    __table_args__ = (
        sa.ForeignKeyConstraint(
            ["company_id", "order_id"], ["work_orders.company_id", "work_orders.id"]
        ),
        sa.CheckConstraint("kind IN ('nfe', 'nfse')"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    company_id: Mapped[UUID]
    order_id: Mapped[UUID] = mapped_column(unique=True)
    kind: Mapped[str]
    reference: Mapped[str] = mapped_column(unique=True)
    actor_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id"))
    actor_name: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now()
    )
