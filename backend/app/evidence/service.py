import logging
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.auth.dependencies import Identity
from app.auth.permissions import Permission
from app.auth.service import lock_company
from app.config import get_settings
from app.errors import AppError
from app.evidence.models import Attachment
from app.evidence.schemas import AttachmentInput, AttachmentView, Gallery
from app.evidence.storage import Storage, StorageError
from app.evidence.upload import Content
from app.orders.models import WorkOrder
from app.orders.service import open_order
from app.registry.service import get_record

logger = logging.getLogger(__name__)


def gallery(db: Session, order: WorkOrder) -> Gallery:
    settings = get_settings()
    rows = db.scalars(
        select(Attachment)
        .where(
            Attachment.company_id == order.company_id,
            Attachment.order_id == order.id,
            Attachment.stored_at.is_not(None),
        )
        .order_by(Attachment.created_at.desc(), Attachment.id)
    )
    active: list[AttachmentView] = []
    removed: list[AttachmentView] = []
    for row in rows:
        target = removed if row.removed_at else active
        target.append(AttachmentView.model_validate(row))
    return Gallery(
        active=active,
        removed=removed,
        max_upload_bytes=settings.max_upload_bytes,
        max_attachments=settings.max_attachments_per_order,
    )


def attachment_for(
    db: Session, order: WorkOrder, attachment_id: UUID, *, include_removed: bool = False
) -> Attachment:
    query = select(Attachment).where(
        Attachment.company_id == order.company_id,
        Attachment.order_id == order.id,
        Attachment.id == attachment_id,
        Attachment.stored_at.is_not(None),
    )
    if not include_removed:
        query = query.where(Attachment.removed_at.is_(None))
    row = db.scalar(query)
    if row is None:
        raise AppError(404, "not_found", "Evidência não encontrada.")
    return row


def check_capacity(db: Session, order: WorkOrder) -> None:
    active = db.scalar(
        select(func.count())
        .select_from(Attachment)
        .where(
            Attachment.company_id == order.company_id,
            Attachment.order_id == order.id,
            Attachment.stored_at.is_not(None),
            Attachment.removed_at.is_(None),
        )
    )
    if active is not None and active >= get_settings().max_attachments_per_order:
        raise AppError(409, "attachment_limit", "A OS atingiu o limite de evidências ativas.")


def mutable_order(
    db: Session, actor: Identity, order_id: UUID, permission: Permission
) -> WorkOrder:
    company = lock_company(db, actor, permission)
    order = get_record(db, WorkOrder, company.id, order_id)
    open_order(order)
    return order


def store_attachment(
    db: Session,
    actor: Identity,
    order_id: UUID,
    storage: Storage,
    metadata: AttachmentInput,
    content: Content,
) -> AttachmentView:
    """Reserve a recoverable key before writing bytes, then activate it under the order lock."""
    order = mutable_order(db, actor, order_id, Permission.ORDER_OPERATE)
    check_capacity(db, order)
    attachment = Attachment(
        company_id=order.company_id,
        order_id=order.id,
        author_id=actor.user.id,
        author_name=actor.user.name,
        category=metadata.category,
        caption=metadata.caption,
        media_type=content.media_type,
        size=content.size,
    )
    db.add(attachment)
    db.flush()
    attachment_id = attachment.id
    db.commit()

    try:
        order = mutable_order(db, actor, order_id, Permission.ORDER_OPERATE)
        check_capacity(db, order)
        pending = db.scalar(
            select(Attachment)
            .where(
                Attachment.company_id == order.company_id,
                Attachment.order_id == order.id,
                Attachment.id == attachment_id,
                Attachment.purged_at.is_(None),
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if pending is None:
            raise AppError(409, "upload_expired", "O envio expirou. Selecione o arquivo novamente.")
        storage.put(pending.object_key, content.file, content.size, content.media_type)
        pending.stored_at = datetime.now(UTC)
        view = AttachmentView.model_validate(pending)
        db.commit()
    except (AppError, SQLAlchemyError, StorageError) as error:
        db.rollback()
        try_purge(db, storage, attachment_id)
        if isinstance(error, AppError):
            raise
        raise AppError(
            503, "storage_unavailable", "Não foi possível salvar a evidência. Tente novamente."
        ) from None
    return view


def try_purge(db: Session, storage: Storage, attachment_id: UUID) -> bool:
    """Retry physical deletion only for a row that is no longer reachable by readers."""
    try:
        row = db.scalar(
            select(Attachment)
            .where(
                Attachment.id == attachment_id,
                Attachment.purged_at.is_(None),
                or_(Attachment.stored_at.is_(None), Attachment.removed_at.is_not(None)),
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if row:
            storage.delete(row.object_key)
            row.purged_at = datetime.now(UTC)
        db.commit()
        return True
    except (SQLAlchemyError, StorageError):
        db.rollback()
        logger.warning("Falha ao limpar objeto de evidência. A limpeza poderá ser repetida.")
        return False


def pending_cleanup(db: Session) -> list[UUID]:
    cutoff = datetime.now(UTC) - timedelta(hours=1)
    return list(
        db.scalars(
            select(Attachment.id).where(
                Attachment.purged_at.is_(None),
                or_(
                    Attachment.removed_at.is_not(None),
                    (Attachment.stored_at.is_(None) & (Attachment.created_at < cutoff)),
                ),
            )
        )
    )
