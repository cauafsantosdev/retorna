"""Create the customer, equipment and catalog tables."""

from typing import Any

import sqlalchemy as sa
from alembic import op

revision = "0003_registry"
down_revision = "0002_auth"
branch_labels = None
depends_on = None


def record_columns() -> list[sa.Column[Any]]:
    return [
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("company_id", sa.Uuid(), sa.ForeignKey("companies.id"), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("archived_at", sa.DateTime(timezone=True)),
    ]


def upgrade() -> None:
    op.create_table(
        "customers",
        *record_columns(),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("email", sa.String(254)),
        sa.Column("phone", sa.String(32)),
        sa.Column("notes", sa.Text()),
        sa.UniqueConstraint("company_id", "id"),
    )
    op.create_table(
        "equipment",
        *record_columns(),
        sa.Column("customer_id", sa.Uuid(), nullable=False),
        sa.Column("category", sa.String(80), nullable=False),
        sa.Column("brand", sa.String(80), nullable=False),
        sa.Column("model", sa.String(100), nullable=False),
        sa.Column("identifier", sa.String(100)),
        sa.Column("notes", sa.Text()),
        sa.ForeignKeyConstraint(
            ["company_id", "customer_id"], ["customers.company_id", "customers.id"]
        ),
        sa.UniqueConstraint("company_id", "customer_id", "id"),
    )
    op.create_table(
        "catalog_items",
        *record_columns(),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column(
            "kind",
            sa.Enum(
                "service",
                "part",
                "material",
                name="catalog_kind",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("unit_price", sa.Numeric(12, 2), nullable=False),
        sa.CheckConstraint(
            "unit_price BETWEEN 0 AND 9999999999.99", name="catalog_unit_price_range"
        ),
        sa.UniqueConstraint("company_id", "id"),
    )


def downgrade() -> None:
    op.drop_table("catalog_items")
    op.drop_table("equipment")
    op.drop_table("customers")
