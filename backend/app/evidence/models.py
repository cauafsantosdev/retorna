from datetime import datetime
from uuid import UUID, uuid4

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Attachment(Base):
    __tablename__ = "attachments"
    __table_args__ = (
        sa.UniqueConstraint("public_ref", name="uq_attachments_public_ref"),
        sa.ForeignKeyConstraint(
            ["company_id", "order_id"], ["work_orders.company_id", "work_orders.id"]
        ),
        sa.Index("ix_attachments_order", "company_id", "order_id", "created_at"),
        sa.Index(
            "ix_attachments_pending_cleanup",
            "created_at",
            postgresql_where=sa.text(
                "purged_at IS NULL AND (stored_at IS NULL OR removed_at IS NOT NULL)"
            ),
        ),
        sa.CheckConstraint(
            "category IN ('receipt','diagnosis','before','after','documents','other')"
        ),
        sa.CheckConstraint(
            "media_type IN ('image/jpeg','image/png','image/webp','application/pdf')"
        ),
        sa.CheckConstraint("size > 0"),
        sa.CheckConstraint(
            "(removed_at IS NULL AND removed_by IS NULL AND removed_by_name IS NULL) OR "
            "(removed_at IS NOT NULL AND removed_by IS NOT NULL AND removed_by_name IS NOT NULL "
            "AND stored_at IS NOT NULL)"
        ),
        sa.CheckConstraint("purged_at IS NULL OR stored_at IS NULL OR removed_at IS NOT NULL"),
        sa.CheckConstraint("NOT public OR (stored_at IS NOT NULL AND removed_at IS NULL)"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    public_ref: Mapped[UUID] = mapped_column(server_default=sa.text("gen_random_uuid()"))
    object_key: Mapped[UUID] = mapped_column(unique=True, default=uuid4)
    company_id: Mapped[UUID]
    order_id: Mapped[UUID]
    category: Mapped[str] = mapped_column(sa.String(16))
    caption: Mapped[str] = mapped_column(sa.String(240))
    media_type: Mapped[str] = mapped_column(sa.String(32))
    size: Mapped[int] = mapped_column(sa.BigInteger)
    author_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id"))
    author_name: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now()
    )
    stored_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    public: Mapped[bool] = mapped_column(default=False)
    removed_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    removed_by: Mapped[UUID | None] = mapped_column(sa.ForeignKey("users.id"))
    removed_by_name: Mapped[str | None]
    purged_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
