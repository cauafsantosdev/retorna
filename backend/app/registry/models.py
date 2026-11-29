from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from uuid import UUID, uuid4

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class CatalogKind(StrEnum):
    SERVICE = "service"
    PART = "part"
    MATERIAL = "material"


class ScopedRecord:
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    company_id: Mapped[UUID] = mapped_column(sa.ForeignKey("companies.id"))
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now()
    )
    archived_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))


class Customer(ScopedRecord, Base):
    __tablename__ = "customers"
    __table_args__ = (sa.UniqueConstraint("company_id", "id"),)

    name: Mapped[str] = mapped_column(sa.String(120))
    email: Mapped[str | None] = mapped_column(sa.String(254))
    phone: Mapped[str | None] = mapped_column(sa.String(32))
    notes: Mapped[str | None] = mapped_column(sa.Text)


class Equipment(ScopedRecord, Base):
    __tablename__ = "equipment"
    __table_args__ = (
        sa.ForeignKeyConstraint(
            ["company_id", "customer_id"], ["customers.company_id", "customers.id"]
        ),
        sa.UniqueConstraint("company_id", "customer_id", "id"),
    )

    customer_id: Mapped[UUID]
    customer: Mapped[Customer] = relationship(lazy="raise")
    category: Mapped[str] = mapped_column(sa.String(80))
    brand: Mapped[str] = mapped_column(sa.String(80))
    model: Mapped[str] = mapped_column(sa.String(100))
    identifier: Mapped[str | None] = mapped_column(sa.String(100))
    notes: Mapped[str | None] = mapped_column(sa.Text)


class CatalogItem(ScopedRecord, Base):
    __tablename__ = "catalog_items"
    __table_args__ = (
        sa.UniqueConstraint("company_id", "id"),
        sa.CheckConstraint(
            "unit_price BETWEEN 0 AND 9999999999.99", name="catalog_unit_price_range"
        ),
    )

    name: Mapped[str] = mapped_column(sa.String(120))
    description: Mapped[str | None] = mapped_column(sa.Text)
    kind: Mapped[CatalogKind] = mapped_column(
        sa.Enum(
            CatalogKind,
            values_callable=lambda kinds: [kind.value for kind in kinds],
            native_enum=False,
            create_constraint=True,
            name="catalog_kind",
        )
    )
    unit_price: Mapped[Decimal] = mapped_column(sa.Numeric(12, 2))
