from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from starlette.responses import StreamingResponse

from app.auth.dependencies import Database, Identity, authorize, require_origin
from app.auth.permissions import Permission
from app.auth.service import lock_company
from app.evidence.router import attachment_content
from app.orders.models import WorkOrder
from app.portal import service
from app.portal.schemas import (
    IssuedLink,
    LinkRequest,
    LinkStatus,
    PortalDecision,
    PortalOrder,
    PortalQuote,
)
from app.portal.security import issues, public_digest, revocations, unavailable
from app.registry.service import get_record

router = APIRouter(tags=["portal"])
LINK = "/orders/{order_id}/portal-link"
Manager = Annotated[Identity, Depends(authorize(Permission.PORTAL_MANAGE))]
Write = Annotated[Identity, Depends(authorize(Permission.PORTAL_MANAGE, mutation=True))]
Digest = Annotated[str, Depends(public_digest)]


@router.get(LINK)
def status(order_id: UUID, actor: Manager, db: Database) -> LinkStatus:
    order = get_record(db, WorkOrder, actor.user.company_id, order_id)
    link = service.latest_link(db, order)
    return LinkStatus(
        expires_at=link.expires_at if link and link.expires_at > datetime.now(UTC) else None
    )


@router.post(LINK, status_code=201)
def issue(order_id: UUID, data: LinkRequest, actor: Write, db: Database) -> IssuedLink:
    issues.check(str(actor.user.id))
    company = lock_company(db, actor, Permission.PORTAL_MANAGE)
    order = get_record(db, WorkOrder, company.id, order_id)
    return service.issue_link(db, order, rotate=data.rotate)


@router.delete(LINK, status_code=204)
def revoke(order_id: UUID, actor: Write, db: Database) -> Response:
    revocations.check(str(actor.user.id))
    company = lock_company(db, actor, Permission.PORTAL_MANAGE)
    order = get_record(db, WorkOrder, company.id, order_id)
    link = service.latest_link(db, order)
    if link:
        link.revoked_at = datetime.now(UTC)
    db.commit()
    return Response(status_code=204)


@router.get("/portal")
def view(db: Database, digest: Digest) -> PortalOrder:
    return service.public_order(db, service.valid_link(db, digest))


@router.post("/portal/decision", dependencies=[Depends(require_origin)])
def decision(data: PortalDecision, db: Database, digest: Digest) -> PortalQuote:
    return service.decide(db, digest, data)


@router.get("/portal/attachments/{reference}/content")
def evidence(reference: str, db: Database, digest: Digest) -> StreamingResponse:
    link = service.valid_link(db, digest)
    try:
        public_ref = UUID(reference)
    except ValueError:
        raise unavailable() from None
    attachment = service.public_evidence(db, link, public_ref)
    return attachment_content(attachment, filename_stem="evidencia", missing=unavailable)
