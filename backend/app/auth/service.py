from datetime import UTC, datetime, timedelta
from secrets import token_urlsafe
from uuid import UUID

from psycopg.errors import UniqueViolation
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.dependencies import Identity, authenticate, ensure_permission, unauthorized
from app.auth.models import Company, LoginSession, Role, User
from app.auth.permissions import Permission
from app.auth.schemas import CompanyUpdate, Credentials, UserCreate, UserUpdate
from app.auth.security import check_password, hash_password, login_limiter, session_digest
from app.config import get_settings
from app.errors import AppError


def login(db: Session, credentials: Credentials, previous_token: str | None) -> str:
    """Verify credentials and persist a fresh opaque session."""

    email = credentials.email.lower()
    if not login_limiter.admit(email):
        raise AppError(
            429, "login_limited", "Muitas tentativas. Aguarde um minuto e tente novamente."
        )
    user = db.scalar(select(User).where(User.email == email))
    user_id = user.id if user is not None else None
    password_hash = user.password_hash if user is not None and user.active else None
    db.rollback()
    valid = check_password(credentials.password.get_secret_value(), password_hash)
    if valid and user_id is not None:
        # Serialize session creation with a concurrent change to this account.
        user = db.scalar(
            select(User)
            .where(User.id == user_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if (
            user is not None
            and user.active
            and user.password_hash == password_hash
            and user.email == email
        ):
            now = datetime.now(UTC)
            token = token_urlsafe(32)
            db.add(
                LoginSession(
                    digest=session_digest(token),
                    user_id=user.id,
                    expires_at=now + timedelta(hours=get_settings().session_ttl_hours),
                )
            )
            if previous_token is not None:
                revoke_session(db, session_digest(previous_token), now)
            db.commit()
            return token
    raise AppError(401, "invalid_credentials", "E-mail ou senha inválidos.")


def revoke_session(db: Session, digest: str, now: datetime) -> None:
    db.execute(
        update(LoginSession)
        .where(
            LoginSession.digest == digest,
            LoginSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )


def lock_company(db: Session, identity: Identity, permission: Permission) -> Company:
    """Serialize company writes and recheck the actor under the company lock."""

    company = db.scalar(
        select(Company).where(Company.id == identity.user.company_id).with_for_update()
    )
    if company is None:
        raise unauthorized()
    ensure_permission(authenticate(db, identity.token), permission)
    return company


def update_company(db: Session, identity: Identity, payload: CompanyUpdate) -> Company:
    company = lock_company(db, identity, Permission.COMPANY_UPDATE)
    company.name = payload.name
    company.email = payload.email
    company.phone = payload.phone
    db.commit()
    db.refresh(company)
    return company


def commit_user(db: Session, user: User) -> User:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if isinstance(exc.orig, UniqueViolation):
            message = "Este e-mail já está em uso."
            raise AppError(409, "email_in_use", message, {"body.email": message}) from None
        raise
    db.refresh(user)
    return user


def create_user(db: Session, identity: Identity, payload: UserCreate) -> User:
    password_hash = hash_password(payload.password.get_secret_value())
    company = lock_company(db, identity, Permission.USERS_CREATE)
    user = User(
        company_id=company.id,
        name=payload.name,
        email=payload.email.lower(),
        role=payload.role,
        password_hash=password_hash,
    )
    db.add(user)
    return commit_user(db, user)


def update_user(db: Session, identity: Identity, user_id: UUID, payload: UserUpdate) -> User:
    """Apply account changes and preserve at least one active administrator."""

    password_hash = hash_password(payload.password.get_secret_value()) if payload.password else None
    company = lock_company(db, identity, Permission.USERS_UPDATE)
    user = db.scalar(
        select(User)
        .where(
            User.id == user_id,
            User.company_id == company.id,
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if user is None:
        raise AppError(404, "not_found", "Usuário não encontrado.")
    if (
        user.active
        and user.role == Role.ADMIN
        and (not payload.active or payload.role != Role.ADMIN)
    ):
        others = db.scalar(
            select(func.count())
            .select_from(User)
            .where(
                User.company_id == company.id,
                User.id != user_id,
                User.active.is_(True),
                User.role == Role.ADMIN,
            )
        )
        if not others:
            raise AppError(409, "last_admin", "A empresa precisa manter um administrador ativo.")
    user.name = payload.name
    user.email = payload.email.lower()
    user.role = payload.role
    user.active = payload.active
    if password_hash is not None:
        user.password_hash = password_hash
    if not user.active or password_hash is not None:
        db.execute(
            update(LoginSession)
            .where(
                LoginSession.user_id == user.id,
                LoginSession.revoked_at.is_(None),
            )
            .values(revoked_at=datetime.now(UTC))
        )
    return commit_user(db, user)
