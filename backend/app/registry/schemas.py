from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, StringConstraints

from app.auth.schemas import InputModel, Name
from app.registry.models import CatalogKind

Note = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
ContactPhone = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)]
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Identifier = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Price = Annotated[str, StringConstraints(pattern=r"^[0-9]{1,10}(\.[0-9]{1,6})?$")]
MAX_PRICE = Decimal("9999999999.99")


def price_in_cents(value: str) -> Decimal:
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


class RecordView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None


class CustomerInput(InputModel):
    name: Name
    email: EmailStr | None = None
    phone: ContactPhone | None = None
    notes: Note | None = None


class CustomerView(RecordView, CustomerInput):
    pass


class CustomerSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str


class EquipmentInput(InputModel):
    category: Label
    brand: Label
    model: Identifier
    identifier: Identifier | None = None
    notes: Note | None = None


class EquipmentCreate(EquipmentInput):
    customer_id: UUID


class EquipmentView(RecordView, EquipmentInput):
    customer: CustomerSummary


class CatalogInput(InputModel):
    name: Name
    description: Note | None = None
    kind: CatalogKind
    unit_price: Price


class CatalogView(RecordView):
    name: str
    description: str | None
    kind: CatalogKind
    unit_price: Decimal


class StatusInput(InputModel):
    archived: bool


class Page[T](BaseModel):
    items: list[T]
    page: int
    page_size: int
    total: int
