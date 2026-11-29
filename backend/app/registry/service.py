from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session, joinedload

from app.errors import AppError
from app.registry.models import Customer, Equipment, ScopedRecord
from app.registry.schemas import MAX_PRICE, CatalogInput, Page, price_in_cents

Status = Literal["active", "archived", "all"]


def records[T: ScopedRecord](model: type[T], company_id: UUID) -> Select[T]:
    query = select(model).where(model.company_id == company_id)
    if model is Equipment:
        return query.options(joinedload(Equipment.customer))
    return query


def filter_status[T: ScopedRecord](query: Select[T], model: type[T], status: Status) -> Select[T]:
    if status == "active":
        return query.where(model.archived_at.is_(None))
    if status == "archived":
        return query.where(model.archived_at.is_not(None))
    return query


def paginate[T: ScopedRecord, V: BaseModel](
    db: Session, query: Select[T], page: int, page_size: int, view: type[V]
) -> Page[V]:
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery())) or 0
    items = db.scalars(query.offset((page - 1) * page_size).limit(page_size))
    return Page(
        items=[view.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


def get_record[T: ScopedRecord](
    db: Session, model: type[T], company_id: UUID, record_id: UUID
) -> T:
    record = db.scalar(records(model, company_id).where(model.id == record_id))
    if record is None:
        raise AppError(404, "not_found", "Cadastro não encontrado.")
    return record


def get_equipment(
    db: Session, company_id: UUID, equipment_id: UUID, *, customer_id: UUID
) -> Equipment:
    """Resolve equipment for a specific customer and company."""

    equipment = db.scalar(
        records(Equipment, company_id).where(
            Equipment.id == equipment_id,
            Equipment.customer_id == customer_id,
        )
    )
    if equipment is None:
        raise AppError(404, "not_found", "Equipamento não encontrado para este cliente.")
    return equipment


def active_customer(db: Session, company_id: UUID, customer_id: UUID) -> Customer:
    customer = get_record(db, Customer, company_id, customer_id)
    if customer.archived_at is not None:
        raise AppError(
            409, "customer_archived", "Reative o cliente antes de ativar ou cadastrar equipamentos."
        )
    return customer


def save[T: ScopedRecord](db: Session, model: type[T], record: T) -> T:
    db.add(record)
    db.flush()
    company_id, record_id = record.company_id, record.id
    db.commit()
    return get_record(db, model, company_id, record_id)


def change_status(db: Session, record: ScopedRecord, archived: bool) -> None:
    """Archive or restore a record while keeping customer relationships intact."""

    if archived == (record.archived_at is not None):
        return
    if isinstance(record, Customer) and archived:
        has_equipment = db.scalar(
            select(Equipment.id)
            .where(
                Equipment.company_id == record.company_id,
                Equipment.customer_id == record.id,
                Equipment.archived_at.is_(None),
            )
            .limit(1)
        )
        if has_equipment is not None:
            raise AppError(
                409, "active_equipment", "Arquive os equipamentos ativos deste cliente primeiro."
            )
    if isinstance(record, Equipment) and not archived:
        active_customer(db, record.company_id, record.customer_id)
    record.archived_at = datetime.now(UTC) if archived else None


def catalog_values(payload: CatalogInput) -> dict[str, object]:
    unit_price = price_in_cents(payload.unit_price)
    if unit_price > MAX_PRICE:
        message = "Informe um preço de até R$ 9.999.999.999,99."
        raise AppError(422, "price_out_of_range", message, {"body.unit_price": message})
    return {**payload.model_dump(), "unit_price": unit_price}
