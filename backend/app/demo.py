from datetime import UTC, datetime, timedelta
from decimal import Decimal
from io import BytesIO
from uuid import UUID, uuid5

from PIL import Image, ImageDraw, ImageFont
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.models import Company, Role, User
from app.config import get_settings
from app.errors import AppError
from app.evidence.models import Attachment
from app.evidence.service import check_capacity
from app.evidence.storage import Storage
from app.evidence.upload import Content, validated_content
from app.orders import checklists, service
from app.orders.models import ChecklistTemplate, Quote, Workflow, WorkOrder
from app.orders.schemas import ChecklistVerification, LineInput, OrderCreate, QuoteEdit, Transition
from app.recurrence.models import FiscalSimulation, MaintenanceReminder, NotificationLog
from app.recurrence.service import message_for_reminder, simulate_fiscal
from app.registry.models import CatalogItem, CatalogKind, Customer, Equipment


def lock_company(db: Session, company_id: UUID) -> None:
    db.execute(select(Company.id).where(Company.id == company_id).with_for_update()).scalar_one()


def create_showcase(db: Session, actor: User) -> WorkOrder | None:
    """Create the approval scenario or return the original, preserving all subsequent edits."""
    company_id = actor.company_id
    order_id = uuid5(company_id, "order:showcase")
    existing = db.get(WorkOrder, order_id)
    if existing is not None:
        return existing

    customer = db.get(Customer, uuid5(company_id, "customer:tecnica"))
    equipment = db.get(Equipment, uuid5(company_id, "equipment:DEMO-APRESENTACAO"))
    catalog = db.get(CatalogItem, uuid5(company_id, "catalog:diagnostico"))
    part = db.get(CatalogItem, uuid5(company_id, "catalog:ventoinha"))
    flow = db.get(Workflow, uuid5(company_id, "workflow:tecnica"))
    template = db.get(ChecklistTemplate, uuid5(company_id, "checklist:diagnostico"))
    if (
        not customer
        or customer.archived_at
        or not equipment
        or equipment.archived_at
        or not catalog
        or catalog.archived_at
        or catalog.kind != CatalogKind.SERVICE
        or not flow
        or flow.archived_at
        or not template
        or template.archived_at
        or template.service_id != catalog.id
    ):
        return None

    now = db.execute(select(func.now())).scalar_one()
    quote = Quote(
        id=uuid5(company_id, "quote:showcase"),
        company_id=company_id,
        customer_id=customer.id,
        equipment_id=equipment.id,
        status="draft",
        total=Decimal(0),
        created_at=now,
    )
    items = [LineInput(catalog_id=catalog.id, quantity=Decimal(1))]
    if part and not part.archived_at:
        items.append(LineInput(catalog_id=part.id, quantity=Decimal(1)))
    service.apply_items(db, quote, QuoteEdit(items=items))
    quote.status = "sent"
    quote.sent_at = now
    db.add(quote)
    db.flush()

    order = service.create_order(
        db,
        actor,
        OrderCreate(
            customer_id=customer.id,
            equipment_id=equipment.id,
            service_id=catalog.id,
            workflow_id=flow.id,
            checklist_template_id=template.id,
            quote_id=quote.id,
            without_quote=False,
            diagnosis="Ventilação irregular durante o teste de bancada.",
            internal_note="Caso fictício preparado para apresentação.",
            public_note="A avaliação inicial terminou. Consulte o orçamento deste atendimento.",
            instructions="Combine o horário de retirada com a equipe após a conclusão.",
            due_at=now + timedelta(days=2),
        ),
        order_id=order_id,
        created_at=now,
    )
    if len(order.steps) > 1 and not order.steps[1]["public"]:
        service.transition(
            db,
            order,
            actor,
            Transition(from_step=0, to_step=1, internal_note="Diagnóstico de bancada registrado."),
        )
        service.transition(db, order, actor, Transition(from_step=1, to_step=0))
    if order.steps[0]["public"]:
        for index, step in enumerate(order.steps[1:], start=1):
            if step["name"] == "Orçamento enviado" and step["public"]:
                service.transition(
                    db,
                    order,
                    actor,
                    Transition(
                        from_step=0,
                        to_step=index,
                        public=True,
                        public_note="Orçamento disponível para consulta.",
                    ),
                )
                break
    lead = next((item for item in db.scalars(checklists.items_for(order)) if item.required), None)
    if lead is not None:
        technician = db.scalar(
            select(User)
            .where(User.company_id == company_id, User.active, User.role == Role.TECHNICIAN)
            .order_by(User.id)
            .limit(1)
        )
        checklists.verify(
            lead,
            technician or actor,
            ChecklistVerification(completed=True, observation="Alimentação verificada na bancada."),
        )
    return order


def evidence_image(*, fan_detail: bool) -> BytesIO:
    """Render a synthetic workshop illustration from geometry, with no identifying metadata."""
    image = Image.new("RGB", (768, 480), "#e4efee")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((98, 50, 670, 365), 24, fill="#192e3c")
    draw.rounded_rectangle((120, 72, 648, 343), 16, fill="#306b65")
    draw.rounded_rectangle((145, 98, 300, 281), 10, fill="#153f45")
    for row in range(4):
        for column in range(4):
            x, y = 165 + column * 32, 118 + row * 40
            draw.rectangle((x, y, x + 18, y + 24), fill="#76b8ac")
    color = "#efb66c" if fan_detail else "#b1dfd5"
    draw.ellipse((410, 99, 594, 283), fill="#122d3a", outline=color, width=5)
    for start in range(0, 360, 45):
        draw.pieslice((435, 124, 569, 258), start, start + 26, fill=color)
    draw.ellipse((478, 167, 526, 215), fill="#122d3a")
    draw.rounded_rectangle((73, 348, 695, 379), 14, fill="#274554")
    draw.text(
        (384, 426),
        "Detalhe fictício da ventoinha" if fan_detail else "Registro fictício de bancada",
        fill="#153f45",
        font=ImageFont.load_default(size=23),
        anchor="mm",
    )
    output = BytesIO()
    image.save(output, format="PNG")
    output.seek(0)
    return output


def seed_attachment(
    db: Session, storage: Storage, order: WorkOrder, actor: User, content: Content, *, public: bool
) -> None:
    """Reserve a stable fixture ID and keep its random storage key recoverable across retries."""
    company_id = order.company_id
    order_id = order.id
    attachment_id = uuid5(order_id, f"evidence:{'public' if public else 'private'}")
    attachment = db.get(Attachment, attachment_id)
    if attachment is None:
        check_capacity(db, order)
        db.add(
            Attachment(
                id=attachment_id,
                company_id=company_id,
                order_id=order_id,
                category="receipt" if public else "diagnosis",
                caption="Registro fictício de bancada"
                if public
                else "Detalhe fictício da ventoinha",
                media_type=content.media_type,
                size=content.size,
                author_id=actor.id,
                author_name=actor.name,
            )
        )
        db.commit()

    lock_company(db, company_id)
    attachment = db.get(Attachment, attachment_id, with_for_update=True, populate_existing=True)
    if attachment is not None and attachment.stored_at is None and order.status == "open":
        check_capacity(db, order)
        storage.put(attachment.object_key, content.file, content.size, content.media_type)
        attachment.media_type = content.media_type
        attachment.size = content.size
        attachment.stored_at = datetime.now(UTC)
        attachment.purged_at = None
        attachment.public = public


def seed_simulations(db: Session, actor: User) -> None:
    company_id = actor.company_id
    reminder = db.get(MaintenanceReminder, uuid5(company_id, "recurrence-reminder:recent"))
    if reminder is None:
        return
    notification_id = uuid5(company_id, "notification:showcase")
    if reminder.status == "scheduled" and db.get(NotificationLog, notification_id) is None:
        notification = message_for_reminder(actor, reminder, "email")
        notification.id = notification_id
        db.add(notification)
    if reminder.source_order_id is not None:
        order = db.get(WorkOrder, reminder.source_order_id)
        if order and not db.scalar(
            select(FiscalSimulation.id).where(FiscalSimulation.order_id == order.id)
        ):
            simulate_fiscal(db, actor, order, "nfse")


def seed_showcase(db: Session, company_id: UUID, storage: Storage) -> int | None:
    """Provision the presentation data without issuing portal links or editing seeded history."""
    lock_company(db, company_id)
    actor = db.scalars(
        select(User)
        .where(User.company_id == company_id, User.active, User.role == Role.ADMIN)
        .order_by(User.id)
    ).first()
    if actor is None:
        return None
    order = create_showcase(db, actor)
    seed_simulations(db, actor)
    settings = get_settings()
    if order and order.status == "open":
        for public in (True, False)[: settings.max_attachments_per_order]:
            with evidence_image(fan_detail=not public) as image:
                size = image.getbuffer().nbytes
                with validated_content(image, size, settings.max_upload_bytes) as content:
                    try:
                        seed_attachment(db, storage, order, actor, content, public=public)
                    except AppError as error:
                        if error.code != "attachment_limit":
                            raise
                        break
    number = order.number if order else None
    db.commit()
    return number
