from datetime import date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.registry.models import ScopedRecord


class Workflow(ScopedRecord, Base):
    __tablename__ = "workflows"
    __table_args__ = (
        sa.UniqueConstraint("company_id", "id"),
        sa.CheckConstraint("jsonb_array_length(steps) > 0"),
    )
    name: Mapped[str]
    description: Mapped[str]
    steps: Mapped[list[dict[str, object]]] = mapped_column(JSONB)


class EquipmentLink:
    customer_id: Mapped[UUID]
    equipment_id: Mapped[UUID]


def equipment_fk() -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint(
        ["company_id", "customer_id", "equipment_id"],
        ["equipment.company_id", "equipment.customer_id", "equipment.id"],
    )


class Quote(EquipmentLink, ScopedRecord, Base):
    __tablename__ = "quotes"
    __table_args__ = (
        equipment_fk(),
        sa.UniqueConstraint("company_id", "customer_id", "equipment_id", "id"),
        sa.CheckConstraint("status IN ('draft','sent','approved','rejected')"),
        sa.CheckConstraint("total >= 0 AND version > 0"),
    )
    number: Mapped[int] = mapped_column(sa.Integer, sa.Identity(), unique=True)
    version: Mapped[int] = mapped_column(default=1)
    previous_id: Mapped[UUID | None] = mapped_column(sa.ForeignKey("quotes.id"), unique=True)
    status: Mapped[str] = mapped_column(default="draft")
    valid_until: Mapped[date | None]
    sent_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    decision_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    decision_by: Mapped[UUID | None] = mapped_column(sa.ForeignKey("users.id"))
    decision_source: Mapped[str | None]
    total: Mapped[Decimal] = mapped_column(sa.Numeric(22, 2))
    items: Mapped[list["QuoteItem"]] = relationship(
        order_by="QuoteItem.position", cascade="all, delete-orphan", lazy="selectin"
    )


class QuoteItem(Base):
    __tablename__ = "quote_items"
    __table_args__ = (
        sa.UniqueConstraint("quote_id", "position"),
        sa.CheckConstraint("quantity > 0 AND unit_price >= 0 AND subtotal >= 0"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    quote_id: Mapped[UUID] = mapped_column(sa.ForeignKey("quotes.id"))
    position: Mapped[int]
    catalog_id: Mapped[UUID] = mapped_column(sa.ForeignKey("catalog_items.id"))
    kind: Mapped[str]
    description: Mapped[str]
    quantity: Mapped[Decimal] = mapped_column(sa.Numeric(10, 3))
    unit_price: Mapped[Decimal] = mapped_column(sa.Numeric(12, 2))
    subtotal: Mapped[Decimal] = mapped_column(sa.Numeric(20, 2))


class WorkOrder(EquipmentLink, ScopedRecord, Base):
    __tablename__ = "work_orders"
    __table_args__ = (
        sa.UniqueConstraint("company_id", "id", name="uq_work_orders_company_id"),
        sa.UniqueConstraint(
            "company_id", "customer_id", "equipment_id", "id", name="uq_work_orders_context"
        ),
        sa.CheckConstraint(
            "service_amount IS NULL OR (without_quote AND service_amount >= 0)",
            name="ck_work_orders_service_amount",
        ),
        sa.Index("ix_work_orders_company_created", "company_id", "created_at"),
        sa.Index("ix_work_orders_company_closed", "company_id", "closed_at"),
        sa.ForeignKeyConstraint(
            ["company_id", "service_id", "checklist_template_id"],
            [
                "checklist_templates.company_id",
                "checklist_templates.service_id",
                "checklist_templates.id",
            ],
            name="fk_work_orders_checklist_template",
        ),
        sa.CheckConstraint(
            "(checklist_template_id IS NULL) = (checklist_name IS NULL)",
            name="ck_work_orders_checklist_snapshot",
        ),
        equipment_fk(),
        sa.ForeignKeyConstraint(
            ["company_id", "workflow_id"], ["workflows.company_id", "workflows.id"]
        ),
        sa.ForeignKeyConstraint(
            ["company_id", "service_id"], ["catalog_items.company_id", "catalog_items.id"]
        ),
        sa.ForeignKeyConstraint(
            ["company_id", "customer_id", "equipment_id", "quote_id"],
            ["quotes.company_id", "quotes.customer_id", "quotes.equipment_id", "quotes.id"],
        ),
        sa.CheckConstraint("without_quote = (quote_id IS NULL)"),
        sa.CheckConstraint("status IN ('open','finished','canceled')"),
        sa.CheckConstraint("current_step >= 0 AND current_step < jsonb_array_length(steps)"),
    )
    number: Mapped[int] = mapped_column(sa.Integer, sa.Identity(), unique=True)
    workflow_id: Mapped[UUID]
    workflow_name: Mapped[str]
    service_id: Mapped[UUID]
    service_name: Mapped[str]
    checklist_template_id: Mapped[UUID | None]
    checklist_name: Mapped[str | None]
    customer_name: Mapped[str]
    equipment_name: Mapped[str]
    quote_id: Mapped[UUID | None] = mapped_column(unique=True)
    without_quote: Mapped[bool]
    service_amount: Mapped[Decimal | None] = mapped_column(sa.Numeric(12, 2))
    status: Mapped[str] = mapped_column(default="open")
    steps: Mapped[list[dict[str, object]]] = mapped_column(JSONB)
    current_step: Mapped[int] = mapped_column(default=0)
    diagnosis: Mapped[str] = mapped_column(default="")
    internal_note: Mapped[str] = mapped_column(default="")
    public_note: Mapped[str] = mapped_column(default="")
    instructions: Mapped[str] = mapped_column(default="")
    wait_reason: Mapped[str] = mapped_column(default="")
    publish_wait_reason: Mapped[bool] = mapped_column(server_default=sa.false())
    due_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    started_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))


class OrderEvent(Base):
    __tablename__ = "order_events"
    id: Mapped[int] = mapped_column(sa.BigInteger, primary_key=True)
    order_id: Mapped[UUID] = mapped_column(sa.ForeignKey("work_orders.id"), index=True)
    actor_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id"))
    actor_name: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now()
    )
    action: Mapped[str]
    from_step: Mapped[int | None]
    to_step: Mapped[int | None]
    public: Mapped[bool] = mapped_column(default=False)
    public_note: Mapped[str] = mapped_column(default="")
    internal_note: Mapped[str] = mapped_column(default="")


class ChecklistTemplate(ScopedRecord, Base):
    __tablename__ = "checklist_templates"
    __table_args__ = (
        sa.UniqueConstraint("company_id", "service_id", "id"),
        sa.ForeignKeyConstraint(
            ["company_id", "service_id"], ["catalog_items.company_id", "catalog_items.id"]
        ),
        sa.CheckConstraint("jsonb_array_length(items) BETWEEN 1 AND 60"),
    )

    service_id: Mapped[UUID]
    name: Mapped[str] = mapped_column(sa.String(120))
    items: Mapped[list[dict[str, object]]] = mapped_column(JSONB)


class OrderChecklistItem(Base):
    __tablename__ = "order_checklist_items"
    __table_args__ = (
        sa.ForeignKeyConstraint(
            ["company_id", "order_id"], ["work_orders.company_id", "work_orders.id"]
        ),
        sa.UniqueConstraint("order_id", "position"),
        sa.CheckConstraint("position >= 0"),
        sa.CheckConstraint(
            "(completed_at IS NULL AND completed_by IS NULL AND completed_by_name IS NULL) OR "
            "(completed_at IS NOT NULL AND completed_by IS NOT NULL "
            "AND completed_by_name IS NOT NULL AND touched_at IS NOT NULL)"
        ),
        sa.CheckConstraint("observation = '' OR touched_at IS NOT NULL"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    company_id: Mapped[UUID]
    order_id: Mapped[UUID]
    position: Mapped[int]
    description: Mapped[str] = mapped_column(sa.String(200))
    required: Mapped[bool]
    observation: Mapped[str] = mapped_column(sa.Text, default="")
    touched_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    completed_by: Mapped[UUID | None] = mapped_column(sa.ForeignKey("users.id"))
    completed_by_name: Mapped[str | None]
    completed_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
