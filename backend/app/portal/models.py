from datetime import datetime
from uuid import UUID

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class PublicAccessToken(Base):
    __tablename__ = "public_access_tokens"
    __table_args__ = (
        sa.ForeignKeyConstraint(
            ["company_id", "order_id"], ["work_orders.company_id", "work_orders.id"]
        ),
        sa.Index(
            "uq_public_access_tokens_active_order",
            "company_id",
            "order_id",
            unique=True,
            postgresql_where=sa.text("revoked_at IS NULL"),
        ),
        sa.CheckConstraint("expires_at > created_at"),
    )

    digest: Mapped[str] = mapped_column(sa.String(64), primary_key=True)
    company_id: Mapped[UUID]
    order_id: Mapped[UUID]
    created_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
