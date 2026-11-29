from datetime import UTC, datetime, timedelta
from secrets import token_urlsafe
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.auth.models import Company
from app.config import get_settings
from app.evidence.models import Attachment
from app.orders.models import OrderEvent, Quote, WorkOrder
from app.orders.service import conflict, editable_quote_context, record_decision
from app.portal.models import PublicAccessToken
from app.portal.schemas import (
    IssuedLink,
    PortalDecision,
    PortalEvent,
    PortalOrder,
    PortalQuote,
    PortalQuoteLine,
)
from app.portal.security import token_digest, unavailable
from app.registry.service import get_record

SAO_PAULO = ZoneInfo("America/Sao_Paulo")


def latest_link(db: Session, order: WorkOrder) -> PublicAccessToken | None:
    return db.scalar(
        select(PublicAccessToken).where(
            PublicAccessToken.company_id == order.company_id,
            PublicAccessToken.order_id == order.id,
            PublicAccessToken.revoked_at.is_(None),
        )
    )


def issue_link(db: Session, order: WorkOrder, *, rotate: bool) -> IssuedLink:
    """Issue a credential once, retiring any previously issued link under the company lock."""
    now = datetime.now(UTC)
    previous = latest_link(db, order)
    if previous and previous.expires_at > now and not rotate:
        raise conflict("Já existe um link ativo. Atualize o painel para rotacioná-lo.")
    if previous:
        previous.revoked_at = now
        db.flush()
    token = token_urlsafe(32)
    settings = get_settings()
    expires_at = now + timedelta(days=settings.public_token_ttl_days)
    db.add(
        PublicAccessToken(
            digest=token_digest(token),
            company_id=order.company_id,
            order_id=order.id,
            created_at=now,
            expires_at=expires_at,
        )
    )
    db.commit()
    return IssuedLink(url=f"{settings.trusted_origin}/acompanhar/{token}", expires_at=expires_at)


def valid_link(db: Session, digest: str) -> PublicAccessToken:
    link = db.scalar(
        select(PublicAccessToken)
        .where(
            PublicAccessToken.digest == digest,
            PublicAccessToken.revoked_at.is_(None),
            PublicAccessToken.expires_at > datetime.now(UTC),
        )
        .execution_options(populate_existing=True)
    )
    if link is None:
        raise unavailable()
    return link


def evidence_query(link: PublicAccessToken) -> Select[Attachment]:
    return select(Attachment).where(
        Attachment.company_id == link.company_id,
        Attachment.order_id == link.order_id,
        Attachment.public.is_(True),
        Attachment.stored_at.is_not(None),
        Attachment.removed_at.is_(None),
    )


def public_evidence(db: Session, link: PublicAccessToken, reference: UUID) -> Attachment:
    attachment = db.scalar(evidence_query(link).where(Attachment.public_ref == reference))
    if attachment is None:
        raise unavailable()
    return attachment


def current_quote(db: Session, order: WorkOrder) -> Quote | None:
    if order.quote_id is None:
        return None
    return get_record(db, Quote, order.company_id, order.quote_id)


def within_validity(quote: Quote) -> bool:
    return quote.valid_until is None or quote.valid_until >= datetime.now(SAO_PAULO).date()


def project_quote(quote: Quote | None, order_status: str) -> PortalQuote | None:
    if (
        quote is None
        or quote.sent_at is None
        or quote.status not in ("sent", "approved", "rejected")
    ):
        return None
    return PortalQuote(
        number=quote.number,
        version=quote.version,
        status=quote.status,
        sent_at=quote.sent_at,
        decision_at=quote.decision_at,
        valid_until=quote.valid_until,
        can_decide=quote.status == "sent" and order_status == "open" and within_validity(quote),
        items=[
            PortalQuoteLine(
                description=item.description,
                quantity=item.quantity,
                unit_price=item.unit_price,
                subtotal=item.subtotal,
            )
            for item in quote.items
        ],
        total=quote.total,
    )


def public_stage(order: WorkOrder, index: int | None) -> str | None:
    if index is None or not 0 <= index < len(order.steps):
        return None
    step = order.steps[index]
    return str(step["name"]) if step["public"] is True else None


def public_timeline(db: Session, order: WorkOrder) -> list[PortalEvent]:
    events = db.scalars(
        select(OrderEvent)
        .where(
            OrderEvent.order_id == order.id,
            OrderEvent.public.is_(True),
            OrderEvent.action == "transition",
        )
        .order_by(OrderEvent.id.desc())
    )
    timeline = []
    for event in events:
        stage = public_stage(order, event.to_step)
        if stage is not None and public_stage(order, event.from_step) is not None:
            timeline.append(PortalEvent(stage=stage, note=event.public_note, at=event.created_at))
    return timeline


def public_order(db: Session, link: PublicAccessToken) -> PortalOrder:
    """Build the public payload from the allowed fields of the linked OS."""
    order = get_record(db, WorkOrder, link.company_id, link.order_id)
    company_name = db.scalar(select(Company.name).where(Company.id == link.company_id))
    timeline = public_timeline(db, order)
    stage = public_stage(order, order.current_step)
    if stage is None and timeline:
        stage = timeline[0].stage
    evidence = db.scalars(evidence_query(link).order_by(Attachment.created_at, Attachment.id))
    return PortalOrder.model_validate(
        {
            "number": order.number,
            "company": company_name,
            "service": order.service_name,
            "equipment": order.equipment_name,
            "stage": stage,
            "status": order.status,
            "timeline": timeline,
            "public_note": order.public_note,
            "instructions": order.instructions,
            "wait_reason": order.wait_reason if order.publish_wait_reason else "",
            "due_at": order.due_at,
            "overdue": order.status == "open"
            and order.due_at is not None
            and order.due_at < datetime.now(UTC),
            "closed_at": order.closed_at,
            "quote": project_quote(current_quote(db, order), order.status),
            "evidence": [
                {
                    "reference": attachment.public_ref,
                    "category": attachment.category,
                    "caption": attachment.caption,
                    "media_type": attachment.media_type,
                    "created_at": attachment.created_at,
                }
                for attachment in evidence
            ],
        }
    )


def decide(db: Session, digest: str, data: PortalDecision) -> PortalQuote:
    """Serialize a decision with manual approval, revisions, closure and link changes."""
    company_id = valid_link(db, digest).company_id
    db.execute(select(Company.id).where(Company.id == company_id).with_for_update()).scalar_one()
    link = valid_link(db, digest)
    order = get_record(db, WorkOrder, link.company_id, link.order_id)
    quote = current_quote(db, order)
    if quote is None or (quote.number, quote.version) != (data.number, data.version):
        raise conflict("O orçamento mudou. Atualize o acompanhamento antes de decidir.")
    if not (quote.status == data.status and quote.decision_source == "portal"):
        editable_quote_context(db, quote)
        if not within_validity(quote):
            raise conflict("O prazo para decidir este orçamento terminou.")
        record_decision(quote, data.status, actor=None)
    result = project_quote(quote, order.status)
    if result is None:
        raise conflict("A decisão exige uma versão enviada e ainda pendente.")
    db.commit()
    return result
