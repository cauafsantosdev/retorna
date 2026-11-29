from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.auth.schemas import InputModel, Name

Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
Color = Annotated[str, StringConstraints(pattern=r"^#[a-fA-F0-9]{6}$")]
Quantity = Annotated[
    Decimal, Field(gt=0, max_digits=10, decimal_places=3, le=Decimal("9999999.999"))
]
Money = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]
QuoteStatus = Literal["draft", "sent", "approved", "rejected"]
OrderStatus = Literal["open", "finished", "canceled"]


class Step(InputModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    color: Color
    public: bool


class WorkflowInput(InputModel):
    name: Name
    description: Text = ""
    steps: Annotated[list[Step], Field(min_length=1, max_length=60)]


class WorkflowView(WorkflowInput):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    archived_at: datetime | None


class LineInput(InputModel):
    catalog_id: UUID
    quantity: Quantity
    unit_price: Money | None = None
    description: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
        | None
    ) = None


class QuoteEdit(InputModel):
    valid_until: date | None = None
    items: Annotated[list[LineInput], Field(min_length=1, max_length=100)]


class QuoteCreate(QuoteEdit):
    customer_id: UUID
    equipment_id: UUID


class View(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class LineView(View):
    catalog_id: UUID
    kind: str
    description: str
    quantity: Decimal
    unit_price: Decimal
    subtotal: Decimal


class QuoteSummary(View):
    id: UUID
    number: int
    version: int
    status: QuoteStatus
    customer_id: UUID
    equipment_id: UUID
    total: Decimal
    valid_until: date | None


class QuoteView(QuoteSummary):
    previous_id: UUID | None
    sent_at: datetime | None
    decision_at: datetime | None
    decision_source: str | None
    decision_by: UUID | None
    items: list[LineView]


class QuoteDetail(QuoteView):
    can_revise: bool
    successor_id: UUID | None
    order_id: UUID | None
    order_status: OrderStatus | None


class Decision(InputModel):
    status: Literal["approved", "rejected"]


class OrderNotes(InputModel):
    diagnosis: Text = ""
    internal_note: Text = ""
    public_note: Text = ""
    instructions: Text = ""
    wait_reason: Text = ""
    publish_wait_reason: bool = False
    due_at: AwareDatetime | None = None


class OrderSetup(OrderNotes):
    workflow_id: UUID
    quote_id: UUID | None = None
    checklist_template_id: UUID | None = None
    without_quote: bool
    service_amount: Money | None = None

    @model_validator(mode="after")
    def require_quote_choice(self) -> Self:
        if self.without_quote != (self.quote_id is None):
            raise ValueError("Selecione um orçamento ou informe serviço sem orçamento.")
        if not self.without_quote and self.service_amount is not None:
            raise ValueError("O valor de uma OS com orçamento vem da versão aprovada.")
        return self


class OrderCreate(OrderSetup):
    customer_id: UUID
    equipment_id: UUID
    service_id: UUID


class Transition(InputModel):
    from_step: Annotated[int, Field(ge=0)]
    to_step: Annotated[int, Field(ge=0)]
    public: bool = False
    public_note: Text = ""
    internal_note: Text = ""


class Cancellation(InputModel):
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class EventView(View):
    id: int
    action: str
    actor_name: str
    created_at: datetime
    from_step: int | None
    to_step: int | None
    public: bool
    public_note: str
    internal_note: str


class OrderSummary(View):
    id: UUID
    number: int
    customer_id: UUID
    equipment_id: UUID
    customer_name: str
    equipment_name: str
    service_name: str
    status: OrderStatus
    created_at: datetime
    closed_at: datetime | None


class ChecklistItemInput(InputModel):
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
    ]
    required: bool


class ChecklistTemplateInput(InputModel):
    name: Name
    service_id: UUID
    items: Annotated[list[ChecklistItemInput], Field(min_length=1, max_length=60)]


class ChecklistTemplateView(ChecklistTemplateInput):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    archived_at: datetime | None


class ChecklistSelection(InputModel):
    checklist_template_id: UUID | None


class ChecklistVerification(InputModel):
    completed: bool
    observation: Text = ""


class ChecklistItemView(View):
    id: UUID
    position: int
    description: str
    required: bool
    observation: str
    completed_at: datetime | None
    completed_by: UUID | None
    completed_by_name: str | None


class OrderView(OrderSummary, OrderNotes):
    workflow_name: str
    service_id: UUID
    checklist_template_id: UUID | None
    checklist_name: str | None
    checklist_locked: bool = False
    checklist_items: list[ChecklistItemView] = Field(default_factory=list)
    steps: list[Step]
    current_step: int
    started_at: datetime | None
    without_quote: bool
    quote_id: UUID | None
    quote_status: QuoteStatus | None = None
    events: list[EventView] = Field(default_factory=list)
