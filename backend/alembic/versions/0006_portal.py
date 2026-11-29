"""Add revocable public links and evidence references

Revision ID: 0006_portal
Revises: 0005_evidence
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006_portal"
down_revision: str | None = "0005_evidence"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "public_access_tokens",
        sa.Column("digest", sa.String(64), primary_key=True),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.Column("order_id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
        sa.ForeignKeyConstraint(
            ["company_id", "order_id"], ["work_orders.company_id", "work_orders.id"]
        ),
        sa.CheckConstraint("expires_at > created_at"),
    )
    op.create_index(
        "uq_public_access_tokens_active_order",
        "public_access_tokens",
        ["company_id", "order_id"],
        unique=True,
        postgresql_where=sa.text("revoked_at IS NULL"),
    )
    op.add_column(
        "attachments",
        sa.Column(
            "public_ref", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
    )
    op.create_unique_constraint("uq_attachments_public_ref", "attachments", ["public_ref"])
    op.add_column(
        "work_orders",
        sa.Column("publish_wait_reason", sa.Boolean(), server_default=sa.false(), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("work_orders", "publish_wait_reason")
    op.drop_constraint("uq_attachments_public_ref", "attachments", type_="unique")
    op.drop_column("attachments", "public_ref")
    op.drop_table("public_access_tokens")
