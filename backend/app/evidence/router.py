from collections.abc import Callable, Iterator
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool
from starlette.responses import StreamingResponse

from app.auth.dependencies import Database, Identity, authorize, private_response
from app.auth.permissions import Permission
from app.config import get_settings
from app.errors import AppError
from app.evidence import service
from app.evidence.models import Attachment
from app.evidence.schemas import EXTENSIONS, AttachmentView, Gallery, Visibility
from app.evidence.storage import ObjectMissing, ObjectReader, StorageError, get_storage
from app.evidence.upload import read_upload, upload_parts, validated_content
from app.orders.models import WorkOrder
from app.orders.service import open_order
from app.registry.service import get_record

router = APIRouter(
    prefix="/orders/{order_id}/attachments",
    tags=["evidence"],
    dependencies=[Depends(private_response)],
)
Read = Annotated[Identity, Depends(authorize(Permission.ORDER_READ))]
Operate = Annotated[Identity, Depends(authorize(Permission.ORDER_OPERATE, mutation=True))]
Share = Annotated[Identity, Depends(authorize(Permission.EVIDENCE_SHARE, mutation=True))]


@router.get("")
def attachments(order_id: UUID, db: Database, actor: Read) -> Gallery:
    return service.gallery(db, get_record(db, WorkOrder, actor.user.company_id, order_id))


@router.post(
    "",
    status_code=201,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "multipart/form-data": {
                    "schema": {
                        "type": "object",
                        "required": ["file", "category"],
                        "properties": {
                            "file": {"type": "string", "format": "binary"},
                            "category": {"type": "string"},
                            "caption": {"type": "string", "maxLength": 240},
                        },
                    }
                }
            },
        }
    },
)
async def upload(order_id: UUID, request: Request, db: Database, actor: Operate) -> AttachmentView:
    limit = get_settings().max_upload_bytes

    def preflight() -> None:
        order = get_record(db, WorkOrder, actor.user.company_id, order_id)
        open_order(order)
        service.check_capacity(db, order)
        db.rollback()

    await run_in_threadpool(preflight)
    form = await read_upload(request, limit)
    try:
        file, metadata = upload_parts(form.multi_items())

        def save() -> AttachmentView:
            with validated_content(file.file, file.size or 0, limit) as content:
                return service.store_attachment(
                    db, actor, order_id, get_storage(), metadata, content
                )

        return await run_in_threadpool(save)
    finally:
        await form.close()


def chunks(reader: ObjectReader) -> Iterator[bytes]:
    while data := reader.read(64 * 1024):
        yield data


@router.get("/{attachment_id}/content")
def download(
    order_id: UUID, attachment_id: UUID, db: Database, actor: Read, download: bool = False
) -> StreamingResponse:
    order = get_record(db, WorkOrder, actor.user.company_id, order_id)
    attachment = service.attachment_for(db, order, attachment_id)
    return attachment_content(
        attachment,
        filename_stem=f"evidencia-{attachment.id}",
        missing=lambda: AppError(404, "not_found", "Arquivo da evidência indisponível."),
        download=download,
    )


def attachment_content(
    attachment: Attachment,
    *,
    filename_stem: str,
    missing: Callable[[], AppError],
    download: bool = False,
) -> StreamingResponse:
    try:
        reader = get_storage().open(attachment.object_key)
    except ObjectMissing:
        raise missing() from None
    except StorageError:
        raise AppError(
            503, "storage_unavailable", "Arquivo temporariamente indisponível."
        ) from None
    disposition = (
        "attachment" if download or attachment.media_type == "application/pdf" else "inline"
    )
    filename = f"{filename_stem}.{EXTENSIONS[attachment.media_type]}"
    return StreamingResponse(
        chunks(reader),
        media_type=attachment.media_type,
        background=BackgroundTask(reader.close),
        headers={
            "Cache-Control": "private, no-store",
            "Content-Disposition": f'{disposition}; filename="{filename}"',
            "Content-Length": str(attachment.size),
            "Content-Security-Policy": "sandbox; default-src 'none'",
            "Cross-Origin-Resource-Policy": "same-origin",
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.put("/{attachment_id}/visibility")
def change_visibility(
    order_id: UUID, attachment_id: UUID, data: Visibility, db: Database, actor: Share
) -> AttachmentView:
    order = service.mutable_order(db, actor, order_id, Permission.EVIDENCE_SHARE)
    attachment = service.attachment_for(db, order, attachment_id)
    attachment.public = data.public
    view = AttachmentView.model_validate(attachment)
    db.commit()
    return view


@router.delete("/{attachment_id}")
def remove(order_id: UUID, attachment_id: UUID, db: Database, actor: Operate) -> AttachmentView:
    order = service.mutable_order(db, actor, order_id, Permission.ORDER_OPERATE)
    attachment = service.attachment_for(db, order, attachment_id, include_removed=True)
    if attachment.removed_at is None:
        attachment.removed_at = datetime.now(UTC)
        attachment.removed_by = actor.user.id
        attachment.removed_by_name = actor.user.name
        attachment.public = False
    view = AttachmentView.model_validate(attachment)
    db.commit()
    service.try_purge(db, get_storage(), attachment_id)
    return view
