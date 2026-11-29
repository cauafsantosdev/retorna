from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.auth.schemas import InputModel
from app.evidence.schemas import Category, MediaType
from app.orders.schemas import Decision, OrderStatus


class LinkRequest(InputModel):
    rotate: bool = False


class LinkStatus(BaseModel):
    expires_at: datetime | None


class IssuedLink(BaseModel):
    url: str
    expires_at: datetime


class PortalDecision(Decision):
    number: Annotated[int, Field(strict=True, gt=0, le=2147483647)]
    version: Annotated[int, Field(strict=True, gt=0, le=2147483647)]


class PortalQuoteLine(BaseModel):
    description: str
    quantity: Decimal
    unit_price: Decimal
    subtotal: Decimal


class PortalQuote(BaseModel):
    number: int
    version: int
    status: Literal["sent", "approved", "rejected"]
    sent_at: datetime
    decision_at: datetime | None
    valid_until: date | None
    can_decide: bool
    items: list[PortalQuoteLine]
    total: Decimal


class PortalEvent(BaseModel):
    stage: str
    note: str
    at: datetime


class PortalEvidence(BaseModel):
    reference: UUID
    category: Category
    caption: str
    media_type: MediaType
    created_at: datetime


class PortalOrder(BaseModel):
    number: int
    company: str
    service: str
    equipment: str
    stage: str | None
    status: OrderStatus
    timeline: list[PortalEvent]
    public_note: str
    instructions: str
    wait_reason: str
    due_at: datetime | None
    overdue: bool
    closed_at: datetime | None
    quote: PortalQuote | None
    evidence: list[PortalEvidence]
