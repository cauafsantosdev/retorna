from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select

from app.auth import service
from app.auth.dependencies import (
    Database,
    Identity,
    authorize,
    private_response,
    require_csrf,
    require_origin,
    session_token,
    unauthorized,
)
from app.auth.models import Company, User
from app.auth.permissions import PERMISSIONS, Permission
from app.auth.schemas import (
    CompanyUpdate,
    CompanyView,
    Credentials,
    SessionView,
    UserCreate,
    UserUpdate,
    UserView,
)
from app.auth.security import COOKIE_NAME, csrf_token
from app.config import get_settings

router = APIRouter(dependencies=[Depends(private_response)])


@router.post("/auth/login", status_code=204, dependencies=[Depends(require_origin)], tags=["auth"])
def login(payload: Credentials, request: Request, response: Response, db: Database) -> None:
    settings = get_settings()
    token = service.login(db, payload, session_token(request))
    response.set_cookie(
        COOKIE_NAME,
        token,
        httponly=True,
        secure=settings.secure_cookie,
        samesite="lax",
        max_age=settings.session_ttl_hours * 3600,
    )


@router.get("/auth/session", tags=["auth"])
def session_view(
    db: Database,
    identity: Annotated[Identity, Depends(authorize(Permission.WORKSPACE_READ))],
) -> SessionView:
    company = db.get(Company, identity.user.company_id)
    if company is None:
        raise unauthorized()
    return SessionView(
        name=identity.user.name,
        role=identity.user.role,
        company_name=company.name,
        permissions=sorted(PERMISSIONS[identity.user.role]),
        csrf_token=csrf_token(identity.token),
    )


@router.post("/auth/logout", status_code=204, tags=["auth"])
def logout(
    response: Response, db: Database, identity: Annotated[Identity, Depends(require_csrf)]
) -> None:
    service.revoke_session(db, identity.session.digest, datetime.now(UTC))
    db.commit()
    response.delete_cookie(
        COOKIE_NAME, httponly=True, secure=get_settings().secure_cookie, samesite="lax"
    )


@router.get("/company", response_model=CompanyView, tags=["company"])
def company_view(
    db: Database,
    identity: Annotated[Identity, Depends(authorize(Permission.COMPANY_READ))],
) -> Company:
    company = db.get(Company, identity.user.company_id)
    if company is None:
        raise unauthorized()
    return company


@router.put("/company", response_model=CompanyView, tags=["company"])
def update_company(
    payload: CompanyUpdate,
    db: Database,
    identity: Annotated[Identity, Depends(authorize(Permission.COMPANY_UPDATE, mutation=True))],
) -> Company:
    return service.update_company(db, identity, payload)


@router.get("/users", response_model=list[UserView], tags=["users"])
def users(
    db: Database,
    identity: Annotated[Identity, Depends(authorize(Permission.USERS_LIST))],
) -> list[User]:
    return list(
        db.scalars(
            select(User)
            .where(
                User.company_id == identity.user.company_id,
            )
            .order_by(User.name, User.id)
        )
    )


@router.post("/users", response_model=UserView, status_code=201, tags=["users"])
def create_user(
    payload: UserCreate,
    db: Database,
    identity: Annotated[Identity, Depends(authorize(Permission.USERS_CREATE, mutation=True))],
) -> User:
    return service.create_user(db, identity, payload)


@router.put("/users/{user_id}", response_model=UserView, tags=["users"])
def update_user(
    user_id: UUID,
    payload: UserUpdate,
    db: Database,
    identity: Annotated[Identity, Depends(authorize(Permission.USERS_UPDATE, mutation=True))],
) -> User:
    return service.update_user(db, identity, user_id, payload)
