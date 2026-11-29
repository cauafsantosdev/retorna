from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import Select, delete, select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.errors import AppError
from app.orders.models import ChecklistTemplate, OrderChecklistItem, WorkOrder
from app.orders.schemas import ChecklistTemplateInput, ChecklistVerification
from app.registry.models import CatalogItem, CatalogKind
from app.registry.service import get_record


def items_for(order: WorkOrder) -> Select[OrderChecklistItem]:
    return select(OrderChecklistItem).where(
        OrderChecklistItem.company_id == order.company_id,
        OrderChecklistItem.order_id == order.id,
    )


def validate_service(db: Session, company_id: UUID, service_id: UUID) -> None:
    catalog = get_record(db, CatalogItem, company_id, service_id)
    if catalog.kind != CatalogKind.SERVICE or catalog.archived_at:
        raise AppError(409, "invalid_service", "Selecione um serviço ativo.")


def set_template(db: Session, template: ChecklistTemplate, data: ChecklistTemplateInput) -> None:
    # A template keeps its service after creation. A different service gets its own template.
    if template.service_id is not None and template.service_id != data.service_id:
        raise AppError(409, "invalid_service", "Crie outro modelo para um serviço diferente.")
    if template.service_id is None:
        validate_service(db, template.company_id, data.service_id)
    template.service_id = data.service_id
    template.name = data.name
    template.items = [item.model_dump() for item in data.items]


def select_template(db: Session, order: WorkOrder, template_id: UUID | None) -> None:
    """Replace only an untouched snapshot while the caller holds the company lock."""
    if order.checklist_template_id == template_id:
        return
    if db.scalar(items_for(order).where(OrderChecklistItem.touched_at.is_not(None)).limit(1)):
        raise AppError(
            409, "checklist_filled", "O checklist já foi preenchido e deve ser preservado."
        )
    template = None
    if template_id is not None:
        template = get_record(db, ChecklistTemplate, order.company_id, template_id)
        if template.archived_at or template.service_id != order.service_id:
            raise AppError(409, "invalid_checklist", "Selecione um modelo ativo deste serviço.")

    db.execute(
        delete(OrderChecklistItem).where(
            OrderChecklistItem.company_id == order.company_id,
            OrderChecklistItem.order_id == order.id,
        )
    )
    order.checklist_template_id = template_id
    order.checklist_name = template.name if template else None
    if template:
        db.add_all(
            OrderChecklistItem(
                company_id=order.company_id,
                order_id=order.id,
                position=position,
                description=item["description"],
                required=item["required"],
            )
            for position, item in enumerate(template.items)
        )


def verify(item: OrderChecklistItem, actor: User, data: ChecklistVerification) -> None:
    """Record the current verification and preserve attribution for observation-only edits."""
    if (item.completed_at is not None, item.observation) == (data.completed, data.observation):
        return
    now = datetime.now(UTC)
    item.touched_at = item.touched_at or now
    item.observation = data.observation
    if data.completed:
        if item.completed_at is None:
            item.completed_at = now
            item.completed_by = actor.id
            item.completed_by_name = actor.name
    else:
        item.completed_at = None
        item.completed_by = None
        item.completed_by_name = None


def require_complete(db: Session, order: WorkOrder) -> None:
    if db.scalar(
        items_for(order)
        .where(OrderChecklistItem.required, OrderChecklistItem.completed_at.is_(None))
        .limit(1)
    ):
        raise AppError(409, "checklist_incomplete", "Conclua os itens obrigatórios do checklist.")
