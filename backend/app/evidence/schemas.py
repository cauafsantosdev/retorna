from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import StringConstraints

from app.auth.schemas import InputModel
from app.orders.schemas import View

Category = Literal["receipt", "diagnosis", "before", "after", "documents", "other"]
MediaType = Literal["image/jpeg", "image/png", "image/webp", "application/pdf"]
EXTENSIONS: dict[MediaType, str] = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "application/pdf": "pdf",
}


class AttachmentInput(InputModel):
    category: Category
    caption: Annotated[str, StringConstraints(strip_whitespace=True, max_length=240)] = ""


class Visibility(InputModel):
    public: bool


class AttachmentView(View):
    id: UUID
    category: Category
    caption: str
    media_type: MediaType
    size: int
    author_name: str
    created_at: datetime
    public: bool
    removed_at: datetime | None
    removed_by_name: str | None


class Gallery(View):
    active: list[AttachmentView]
    removed: list[AttachmentView]
    max_upload_bytes: int
    max_attachments: int
