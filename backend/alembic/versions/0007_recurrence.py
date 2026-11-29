"""Add maintenance reminders, dashboard inputs, and local simulations

Revision ID: 0007_recurrence
Revises: 0006_portal
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007_recurrence"
down_revision: str | None = "0006_portal"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "companies",
        sa.Column("inactivity_days", sa.Integer(), server_default="180", nullable=False),
    )
    op.create_check_constraint(
        "ck_companies_inactivity_days", "companies", "inactivity_days BETWEEN 1 AND 3650"
    )
    op.add_column("work_orders", sa.Column("service_amount", sa.Numeric(12, 2)))
    op.create_check_constraint(
        "ck_work_orders_service_amount",
        "work_orders",
        "service_amount IS NULL OR (without_quote AND service_amount >= 0)",
    )
    op.create_unique_constraint(
        "uq_work_orders_context", "work_orders", ["company_id", "customer_id", "equipment_id", "id"]
    )
    op.create_index("ix_work_orders_company_created", "work_orders", ["company_id", "created_at"])
    op.create_index("ix_work_orders_company_closed", "work_orders", ["company_id", "closed_at"])
    op.create_table(
        "maintenance_reminders",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.Column("customer_id", sa.Uuid(), nullable=False),
        sa.Column("equipment_id", sa.Uuid(), nullable=False),
        sa.Column("service_id", sa.Uuid(), nullable=False),
        sa.Column("customer_name", sa.String(), nullable=False),
        sa.Column("equipment_name", sa.String(), nullable=False),
        sa.Column("service_name", sa.String(), nullable=False),
        sa.Column("source_order_id", sa.Uuid(), unique=True),
        sa.Column("generated_order_id", sa.Uuid(), unique=True),
        sa.Column("due_date", sa.Date(), nullable=False),
        sa.Column("interval_days", sa.Integer()),
        sa.Column("estimated_amount", sa.Numeric(12, 2)),
        sa.Column("note", sa.String(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("created_by", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("resolved_at", sa.DateTime(timezone=True)),
        sa.ForeignKeyConstraint(
            ["company_id", "customer_id", "equipment_id"],
            ["equipment.company_id", "equipment.customer_id", "equipment.id"],
        ),
        sa.ForeignKeyConstraint(
            ["company_id", "customer_id", "equipment_id", "source_order_id"],
            [
                "work_orders.company_id",
                "work_orders.customer_id",
                "work_orders.equipment_id",
                "work_orders.id",
            ],
        ),
        sa.ForeignKeyConstraint(
            ["company_id", "customer_id", "equipment_id", "generated_order_id"],
            [
                "work_orders.company_id",
                "work_orders.customer_id",
                "work_orders.equipment_id",
                "work_orders.id",
            ],
        ),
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
    )
    op.create_index(
        "ix_reminders_company_due", "maintenance_reminders", ["company_id", "due_date", "id"]
    )
    op.create_table(
        "notification_logs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.Column("order_id", sa.Uuid()),
        sa.Column("reminder_id", sa.Uuid()),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("channel", sa.String(), nullable=False),
        sa.Column("subject", sa.String(), nullable=False),
        sa.Column("content", sa.String(), nullable=False),
        sa.Column("status", sa.String(), server_default="SIMULADO", nullable=False),
        sa.Column("actor_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("actor_name", sa.String(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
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
    )
    op.create_index(
        "ix_notifications_company_created", "notification_logs", ["company_id", "created_at", "id"]
    )
    op.create_index("ix_notifications_order", "notification_logs", ["order_id"])
    op.create_index("ix_notifications_reminder", "notification_logs", ["reminder_id"])
    op.create_table(
        "fiscal_simulations",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.Column("order_id", sa.Uuid(), nullable=False, unique=True),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("reference", sa.String(), nullable=False, unique=True),
        sa.Column("actor_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("actor_name", sa.String(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["company_id", "order_id"], ["work_orders.company_id", "work_orders.id"]
        ),
        sa.CheckConstraint("kind IN ('nfe', 'nfse')"),
    )


def downgrade() -> None:
    op.drop_table("fiscal_simulations")
    op.drop_table("notification_logs")
    op.drop_table("maintenance_reminders")
    op.drop_index("ix_work_orders_company_closed", table_name="work_orders")
    op.drop_index("ix_work_orders_company_created", table_name="work_orders")
    op.drop_constraint("uq_work_orders_context", "work_orders", type_="unique")
    op.drop_constraint("ck_work_orders_service_amount", "work_orders", type_="check")
    op.drop_column("work_orders", "service_amount")
    op.drop_constraint("ck_companies_inactivity_days", "companies", type_="check")
    op.drop_column("companies", "inactivity_days")
