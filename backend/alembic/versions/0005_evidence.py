"""Add order checklists and attachments

Revision ID: 0005_evidence
Revises: 0004_orders
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0005_evidence"
down_revision: str | None = "0004_orders"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "checklist_templates",
        sa.Column("service_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("items", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("jsonb_array_length(items) BETWEEN 1 AND 60"),
        sa.ForeignKeyConstraint(
            ["company_id", "service_id"],
            ["catalog_items.company_id", "catalog_items.id"],
        ),
        sa.ForeignKeyConstraint(
            ["company_id"],
            ["companies.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("company_id", "service_id", "id"),
    )
    op.add_column("work_orders", sa.Column("checklist_template_id", sa.Uuid(), nullable=True))
    op.add_column("work_orders", sa.Column("checklist_name", sa.String(), nullable=True))
    op.create_unique_constraint("uq_work_orders_company_id", "work_orders", ["company_id", "id"])
    op.create_foreign_key(
        "fk_work_orders_checklist_template",
        "work_orders",
        "checklist_templates",
        ["company_id", "service_id", "checklist_template_id"],
        ["company_id", "service_id", "id"],
    )
    op.create_check_constraint(
        "ck_work_orders_checklist_snapshot",
        "work_orders",
        "(checklist_template_id IS NULL) = (checklist_name IS NULL)",
    )
    op.create_table(
        "attachments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("object_key", sa.Uuid(), nullable=False),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.Column("order_id", sa.Uuid(), nullable=False),
        sa.Column("category", sa.String(length=16), nullable=False),
        sa.Column("caption", sa.String(length=240), nullable=False),
        sa.Column("media_type", sa.String(length=32), nullable=False),
        sa.Column("size", sa.BigInteger(), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("author_name", sa.String(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("stored_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("public", sa.Boolean(), nullable=False),
        sa.Column("removed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("removed_by", sa.Uuid(), nullable=True),
        sa.Column("removed_by_name", sa.String(), nullable=True),
        sa.Column("purged_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "category IN ('receipt','diagnosis','before','after','documents','other')"
        ),
        sa.CheckConstraint(
            "media_type IN ('image/jpeg','image/png','image/webp','application/pdf')"
        ),
        sa.CheckConstraint(
            "(removed_at IS NULL AND removed_by IS NULL AND removed_by_name IS NULL) OR "
            "(removed_at IS NOT NULL AND removed_by IS NOT NULL AND removed_by_name IS NOT NULL "
            "AND stored_at IS NOT NULL)"
        ),
        sa.CheckConstraint("NOT public OR (stored_at IS NOT NULL AND removed_at IS NULL)"),
        sa.CheckConstraint("purged_at IS NULL OR stored_at IS NULL OR removed_at IS NOT NULL"),
        sa.CheckConstraint("size > 0"),
        sa.ForeignKeyConstraint(
            ["author_id"],
            ["users.id"],
        ),
        sa.ForeignKeyConstraint(
            ["company_id", "order_id"],
            ["work_orders.company_id", "work_orders.id"],
        ),
        sa.ForeignKeyConstraint(
            ["removed_by"],
            ["users.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("object_key"),
    )
    op.create_index(
        "ix_attachments_order",
        "attachments",
        ["company_id", "order_id", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_attachments_pending_cleanup",
        "attachments",
        ["created_at"],
        unique=False,
        postgresql_where=sa.text(
            "purged_at IS NULL AND (stored_at IS NULL OR removed_at IS NOT NULL)"
        ),
    )
    op.create_table(
        "order_checklist_items",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.Column("order_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("description", sa.String(length=200), nullable=False),
        sa.Column("required", sa.Boolean(), nullable=False),
        sa.Column("observation", sa.Text(), nullable=False),
        sa.Column("touched_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_by", sa.Uuid(), nullable=True),
        sa.Column("completed_by_name", sa.String(), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("observation = '' OR touched_at IS NOT NULL"),
        sa.CheckConstraint(
            "(completed_at IS NULL AND completed_by IS NULL AND completed_by_name IS NULL) OR "
            "(completed_at IS NOT NULL AND completed_by IS NOT NULL "
            "AND completed_by_name IS NOT NULL AND touched_at IS NOT NULL)"
        ),
        sa.CheckConstraint("position >= 0"),
        sa.ForeignKeyConstraint(
            ["company_id", "order_id"],
            ["work_orders.company_id", "work_orders.id"],
        ),
        sa.ForeignKeyConstraint(
            ["completed_by"],
            ["users.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("order_id", "position"),
    )


def downgrade() -> None:
    op.drop_table("order_checklist_items")
    op.drop_table("attachments")
    op.drop_constraint("ck_work_orders_checklist_snapshot", "work_orders", type_="check")
    op.drop_constraint("fk_work_orders_checklist_template", "work_orders", type_="foreignkey")
    op.drop_constraint("uq_work_orders_company_id", "work_orders", type_="unique")
    op.drop_column("work_orders", "checklist_name")
    op.drop_column("work_orders", "checklist_template_id")
    op.drop_table("checklist_templates")
