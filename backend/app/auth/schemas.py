from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, StringConstraints

from app.auth.models import Role

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
NewPassword = Annotated[SecretStr, Field(min_length=12, max_length=128)]


class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Credentials(InputModel):
    email: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=254)]
    password: Annotated[SecretStr, Field(min_length=1, max_length=128)]


class CompanyUpdate(InputModel):
    name: Name
    email: EmailStr | None
    phone: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)] | None
    )


class CompanyView(CompanyUpdate):
    model_config = ConfigDict(from_attributes=True)


class UserFields(InputModel):
    name: Name
    email: EmailStr
    role: Role


class UserCreate(UserFields):
    password: NewPassword


class UserUpdate(UserFields):
    active: bool
    password: NewPassword | None = None


class UserView(UserFields):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    active: bool


class SessionView(BaseModel):
    name: str
    role: Role
    company_name: str
    permissions: list[str]
    csrf_token: str
