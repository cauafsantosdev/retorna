from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from hmac import compare_digest
from typing import Annotated

from fastapi import Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import LoginSession, User
from app.auth.permissions import PERMISSIONS, Permission
from app.auth.security import COOKIE_NAME, TOKEN_PATTERN, csrf_token, session_digest
from app.config import get_settings
from app.db import get_db
from app.errors import AppError

Database = Annotated[Session, Depends(get_db)]


@dataclass(frozen=True, slots=True)
class Identity:
    user: User
    session: LoginSession
    token: str


def unauthorized() -> AppError:
    return AppError(401, "authentication_required", "Entre com sua conta para continuar.")


def forbidden() -> AppError:
    return AppError(403, "permission_denied", "Seu perfil não pode realizar esta ação.")


def require_origin(request: Request) -> None:
    if request.headers.getlist("origin") != [get_settings().trusted_origin]:
        raise AppError(403, "origin_denied", "Origem da solicitação não autorizada.")


def session_token(request: Request) -> str | None:
    token = request.cookies.get(COOKIE_NAME, "")
    return token if TOKEN_PATTERN.fullmatch(token) else None


def authenticate(db: Session, token: str) -> Identity:
    result = db.execute(
        select(LoginSession, User)
        .join(User, User.id == LoginSession.user_id)
        .where(
            LoginSession.digest == session_digest(token),
            LoginSession.revoked_at.is_(None),
            LoginSession.expires_at > datetime.now(UTC),
            User.active.is_(True),
        )
        .execution_options(populate_existing=True)
    ).one_or_none()
    if result is None:
        raise unauthorized()
    session, user = result
    return Identity(user, session, token)


def current_identity(request: Request, db: Database) -> Identity:
    token = session_token(request)
    if token is None:
        raise unauthorized()
    return authenticate(db, token)


CurrentIdentity = Annotated[Identity, Depends(current_identity)]


def require_csrf(request: Request, identity: CurrentIdentity) -> Identity:
    require_origin(request)
    values = request.headers.getlist("x-csrf-token")
    if len(values) != 1 or not compare_digest(
        values[0].encode(), csrf_token(identity.token).encode()
    ):
        raise AppError(403, "csrf_invalid", "Atualize a página e tente novamente.")
    return identity


def ensure_permission(identity: Identity, permission: Permission) -> None:
    if permission not in PERMISSIONS[identity.user.role]:
        raise forbidden()


def authorize(permission: Permission, *, mutation: bool = False) -> Callable[..., Identity]:
    def dependency(
        identity: Annotated[Identity, Depends(require_csrf if mutation else current_identity)],
    ) -> Identity:
        ensure_permission(identity, permission)
        return identity

    return dependency


def private_response(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"
