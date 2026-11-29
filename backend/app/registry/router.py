from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_

from app.auth.dependencies import Database, Identity, authorize, private_response
from app.auth.permissions import Permission
from app.auth.service import lock_company
from app.registry import service
from app.registry.models import CatalogItem, CatalogKind, Customer, Equipment
from app.registry.schemas import (
    CatalogInput,
    CatalogView,
    CustomerInput,
    CustomerView,
    EquipmentCreate,
    EquipmentInput,
    EquipmentView,
    Page,
    StatusInput,
)
from app.registry.service import Status

router = APIRouter(dependencies=[Depends(private_response)], tags=["registry"])

CustomerRead = Annotated[Identity, Depends(authorize(Permission.CUSTOMERS_READ))]
CustomerWrite = Annotated[Identity, Depends(authorize(Permission.CUSTOMERS_WRITE, mutation=True))]
EquipmentRead = Annotated[Identity, Depends(authorize(Permission.EQUIPMENT_READ))]
EquipmentWrite = Annotated[Identity, Depends(authorize(Permission.EQUIPMENT_WRITE, mutation=True))]
CatalogRead = Annotated[Identity, Depends(authorize(Permission.CATALOG_READ))]
CatalogWrite = Annotated[Identity, Depends(authorize(Permission.CATALOG_WRITE, mutation=True))]


class ListFilters:
    def __init__(
        self,
        q: Annotated[str, Query(max_length=120)] = "",
        status: Status = "active",
        page: Annotated[int, Query(ge=1, le=100000)] = 1,
        page_size: Annotated[int, Query(ge=1, le=100)] = 12,
    ) -> None:
        self.q = q.strip()
        self.status = status
        self.page = page
        self.page_size = page_size


Filters = Annotated[ListFilters, Depends()]


@router.get("/customers")
def customers(db: Database, actor: CustomerRead, filters: Filters) -> Page[CustomerView]:
    query = service.records(Customer, actor.user.company_id)
    query = service.filter_status(query, Customer, filters.status)
    if filters.q:
        query = query.where(
            or_(
                Customer.name.icontains(filters.q, autoescape=True),
                Customer.email.icontains(filters.q, autoescape=True),
                Customer.phone.icontains(filters.q, autoescape=True),
            )
        )
    query = query.order_by(Customer.name, Customer.id)
    return service.paginate(db, query, filters.page, filters.page_size, CustomerView)


@router.get("/equipment")
def equipment(
    db: Database,
    actor: EquipmentRead,
    filters: Filters,
    customer_id: UUID | None = None,
) -> Page[EquipmentView]:
    company_id = actor.user.company_id
    query = service.records(Equipment, company_id)
    query = service.filter_status(query, Equipment, filters.status)
    if customer_id is not None:
        service.get_record(db, Customer, company_id, customer_id)
        query = query.where(Equipment.customer_id == customer_id)
    if filters.q:
        query = query.where(
            or_(
                Equipment.category.icontains(filters.q, autoescape=True),
                Equipment.brand.icontains(filters.q, autoescape=True),
                Equipment.model.icontains(filters.q, autoescape=True),
                Equipment.identifier.icontains(filters.q, autoescape=True),
            )
        )
    query = query.order_by(Equipment.brand, Equipment.model, Equipment.id)
    return service.paginate(db, query, filters.page, filters.page_size, EquipmentView)


@router.get("/catalog")
def catalog(
    db: Database,
    actor: CatalogRead,
    filters: Filters,
    kind: CatalogKind | None = None,
) -> Page[CatalogView]:
    query = service.records(CatalogItem, actor.user.company_id)
    query = service.filter_status(query, CatalogItem, filters.status)
    if kind is not None:
        query = query.where(CatalogItem.kind == kind)
    if filters.q:
        query = query.where(
            or_(
                CatalogItem.name.icontains(filters.q, autoescape=True),
                CatalogItem.description.icontains(filters.q, autoescape=True),
            )
        )
    query = query.order_by(CatalogItem.name, CatalogItem.id)
    return service.paginate(db, query, filters.page, filters.page_size, CatalogView)


@router.get("/customers/{customer_id}/equipment/{record_id}", response_model=EquipmentView)
def customer_equipment(
    db: Database, actor: EquipmentRead, customer_id: UUID, record_id: UUID
) -> Equipment:
    return service.get_equipment(db, actor.user.company_id, record_id, customer_id=customer_id)


@router.get("/customers/{record_id}", response_model=CustomerView)
def read_customer(record_id: UUID, db: Database, actor: CustomerRead) -> Customer:
    return service.get_record(db, Customer, actor.user.company_id, record_id)


@router.post("/customers", response_model=CustomerView, status_code=201)
def create_customer(payload: CustomerInput, db: Database, actor: CustomerWrite) -> Customer:
    company = lock_company(db, actor, Permission.CUSTOMERS_WRITE)
    record = Customer(company_id=company.id, **payload.model_dump())
    return service.save(db, Customer, record)


@router.put("/customers/{record_id}", response_model=CustomerView)
def update_customer(
    record_id: UUID, payload: CustomerInput, db: Database, actor: CustomerWrite
) -> Customer:
    company = lock_company(db, actor, Permission.CUSTOMERS_WRITE)
    record = service.get_record(db, Customer, company.id, record_id)
    for key, value in payload.model_dump().items():
        setattr(record, key, value)
    return service.save(db, Customer, record)


@router.put("/customers/{record_id}/status", response_model=CustomerView)
def status_customer(
    record_id: UUID, payload: StatusInput, db: Database, actor: CustomerWrite
) -> Customer:
    company = lock_company(db, actor, Permission.CUSTOMERS_WRITE)
    record = service.get_record(db, Customer, company.id, record_id)
    service.change_status(db, record, payload.archived)
    return service.save(db, Customer, record)


@router.get("/equipment/{record_id}", response_model=EquipmentView)
def read_equipment(record_id: UUID, db: Database, actor: EquipmentRead) -> Equipment:
    return service.get_record(db, Equipment, actor.user.company_id, record_id)


@router.post("/equipment", response_model=EquipmentView, status_code=201)
def create_equipment(payload: EquipmentCreate, db: Database, actor: EquipmentWrite) -> Equipment:
    company = lock_company(db, actor, Permission.EQUIPMENT_WRITE)
    service.active_customer(db, company.id, payload.customer_id)
    record = Equipment(company_id=company.id, **payload.model_dump())
    return service.save(db, Equipment, record)


@router.put("/equipment/{record_id}", response_model=EquipmentView)
def update_equipment(
    record_id: UUID, payload: EquipmentInput, db: Database, actor: EquipmentWrite
) -> Equipment:
    company = lock_company(db, actor, Permission.EQUIPMENT_WRITE)
    record = service.get_record(db, Equipment, company.id, record_id)
    for key, value in payload.model_dump().items():
        setattr(record, key, value)
    return service.save(db, Equipment, record)


@router.put("/equipment/{record_id}/status", response_model=EquipmentView)
def status_equipment(
    record_id: UUID, payload: StatusInput, db: Database, actor: EquipmentWrite
) -> Equipment:
    company = lock_company(db, actor, Permission.EQUIPMENT_WRITE)
    record = service.get_record(db, Equipment, company.id, record_id)
    service.change_status(db, record, payload.archived)
    return service.save(db, Equipment, record)


@router.get("/catalog/{record_id}", response_model=CatalogView)
def read_catalog_item(record_id: UUID, db: Database, actor: CatalogRead) -> CatalogItem:
    return service.get_record(db, CatalogItem, actor.user.company_id, record_id)


@router.post("/catalog", response_model=CatalogView, status_code=201)
def create_catalog_item(payload: CatalogInput, db: Database, actor: CatalogWrite) -> CatalogItem:
    company = lock_company(db, actor, Permission.CATALOG_WRITE)
    record = CatalogItem(company_id=company.id, **service.catalog_values(payload))
    return service.save(db, CatalogItem, record)


@router.put("/catalog/{record_id}", response_model=CatalogView)
def update_catalog_item(
    record_id: UUID, payload: CatalogInput, db: Database, actor: CatalogWrite
) -> CatalogItem:
    company = lock_company(db, actor, Permission.CATALOG_WRITE)
    record = service.get_record(db, CatalogItem, company.id, record_id)
    for key, value in service.catalog_values(payload).items():
        setattr(record, key, value)
    return service.save(db, CatalogItem, record)


@router.put("/catalog/{record_id}/status", response_model=CatalogView)
def status_catalog_item(
    record_id: UUID, payload: StatusInput, db: Database, actor: CatalogWrite
) -> CatalogItem:
    company = lock_company(db, actor, Permission.CATALOG_WRITE)
    record = service.get_record(db, CatalogItem, company.id, record_id)
    service.change_status(db, record, payload.archived)
    return service.save(db, CatalogItem, record)
