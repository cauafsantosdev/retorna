from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from secrets import token_urlsafe
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.auth.models import Company, LoginSession, Role, User
from app.auth.security import COOKIE_NAME, LoginLimiter, hash_password, session_digest
from app.auth.seed import DEMO_COMPANY_ID, DEMO_EMAIL, seed_demo
from app.db import get_engine
from app.main import app

ORIGIN = {"Origin": "http://testserver"}


@pytest.fixture
def password() -> str:
    return token_urlsafe(24)


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(app, base_url="http://testserver") as client:
        yield client


@pytest.fixture
def company(password: str) -> Iterator[Company]:
    with Session(get_engine(), expire_on_commit=False) as db:
        company = Company(name="Oficina de Teste")
        db.add(company)
        db.flush()
        db.add(
            User(
                company_id=company.id,
                name="Admin de Teste",
                role=Role.ADMIN,
                email=f"admin-{uuid4().hex}@oficina.example.com",
                password_hash=hash_password(password),
            )
        )
        db.commit()
        yield company
        users = select(User.id).where(User.company_id == company.id)
        db.execute(delete(LoginSession).where(LoginSession.user_id.in_(users)))
        db.execute(delete(User).where(User.company_id == company.id))
        db.delete(company)
        db.commit()


@pytest.fixture
def admin(company: Company) -> User:
    with Session(get_engine()) as db:
        return db.scalars(select(User).where(User.company_id == company.id)).one()


def login(client: TestClient, email: str, password: str) -> dict[str, str]:
    response = client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}, headers=ORIGIN
    )
    assert response.status_code == 204
    assert response.headers["cache-control"] == "no-store"
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "max-age=43200" in cookie
    assert response.content == b""
    session = client.get("/api/v1/auth/session")
    assert session.status_code == 200
    assert session.headers["cache-control"] == "no-store"
    return {**ORIGIN, "X-CSRF-Token": session.json()["csrf_token"]}


def payload(name: str, role: str) -> dict[str, str]:
    return {"name": name, "email": f"user-{uuid4().hex}@oficina.example.com", "role": role}


def test_anonymous_login_origin_logout_and_replay(
    client: TestClient, admin: User, password: str
) -> None:
    assert client.get("/api/v1/auth/session").status_code == 401
    assert client.get("/api/v1/users").status_code == 401
    assert (
        client.put(
            "/api/v1/company",
            headers=ORIGIN,
            json={"name": "Oficina", "phone": None, "email": None},
        ).status_code
        == 401
    )
    credentials = {"email": admin.email, "password": password}
    for headers in ({}, {"Origin": "https://outra.example.com"}):
        assert (
            client.post("/api/v1/auth/login", headers=headers, json=credentials).status_code == 403
        )
    headers = login(client, admin.email.upper(), password)
    token = client.cookies.get(COOKIE_NAME)
    assert token is not None
    with Session(get_engine()) as db:
        row = db.get(LoginSession, session_digest(token))
        assert row is not None and row.user_id == admin.id
        assert db.get(LoginSession, token) is None
        assert admin.password_hash.startswith("$argon2id$")
    assert client.post("/api/v1/auth/logout", headers=ORIGIN).status_code == 403
    assert client.post("/api/v1/auth/logout", headers=headers).status_code == 204
    assert (
        client.get("/api/v1/auth/session", headers={"Cookie": f"{COOKIE_NAME}={token}"}).status_code
        == 401
    )


def test_expired_session_and_csrf_are_rejected(
    client: TestClient, admin: User, password: str
) -> None:
    headers = login(client, admin.email, password)
    company = {"name": "Oficina alterada", "email": "contato@oficina.example.com", "phone": None}
    route = "/api/v1/company"
    assert (
        client.put(
            route, headers={**headers, "Origin": "http://origin.example.com"}, json=company
        ).json()["error"]["code"]
        == "origin_denied"
    )
    assert client.put(route, headers=ORIGIN, json=company).json()["error"]["code"] == "csrf_invalid"
    assert (
        client.put(route, headers={**headers, "X-CSRF-Token": "outro"}, json=company).status_code
        == 403
    )
    assert client.put(route, headers=headers, json=company).json() == company
    assert client.get(route).json() == company
    with Session(get_engine()) as db:
        db.execute(
            update(LoginSession)
            .where(LoginSession.user_id == admin.id)
            .values(
                expires_at=datetime.now(UTC) - timedelta(seconds=1),
            )
        )
        db.commit()
    assert client.get("/api/v1/auth/session").status_code == 401


@pytest.mark.parametrize("role", [Role.ATTENDANT, Role.TECHNICIAN])
def test_admin_creates_edits_and_deactivates_denied_profiles(
    client: TestClient,
    admin: User,
    password: str,
    role: Role,
) -> None:
    admin_headers = login(client, admin.email, password)
    data = payload("Operação", role)
    created = client.post(
        "/api/v1/users", headers=admin_headers, json={**data, "password": password}
    )
    assert created.status_code == 201
    user = created.json()
    assert set(user) == {"id", "name", "email", "role", "active"}
    user_url = f"/api/v1/users/{user['id']}"
    assert (
        client.post(
            "/api/v1/users", headers=admin_headers, json={**data, "password": password}
        ).status_code
        == 409
    )
    assert (
        client.put(
            user_url,
            headers=admin_headers,
            json={**data, "active": True, "name": "Operação Editada"},
        ).status_code
        == 200
    )
    with TestClient(app) as staff:
        headers = login(staff, data["email"], password)
        assert staff.get("/api/v1/auth/session").json()["name"] == "Operação Editada"
        assert staff.get("/api/v1/users").status_code == 403
        assert staff.get("/api/v1/company").status_code == 403
        assert (
            staff.put(
                "/api/v1/company",
                headers=headers,
                json={"name": "Alteração", "email": None, "phone": None},
            ).status_code
            == 403
        )
        assert (
            staff.post(
                "/api/v1/users", headers=headers, json={**data, "password": password}
            ).status_code
            == 403
        )
        assert (
            client.put(user_url, headers=admin_headers, json={**data, "active": False}).status_code
            == 200
        )
        assert staff.get("/api/v1/auth/session").status_code == 401
        assert (
            client.put(user_url, headers=admin_headers, json={**data, "active": True}).status_code
            == 200
        )
        assert staff.get("/api/v1/auth/session").status_code == 401
        login(staff, data["email"], password)
        changed_password = token_urlsafe(24)
        assert (
            client.put(
                user_url,
                headers=admin_headers,
                json={**data, "active": True, "password": changed_password},
            ).status_code
            == 200
        )
        assert staff.get("/api/v1/auth/session").status_code == 401
        login(staff, data["email"], changed_password)


def test_cross_company_scope_and_last_admin(client: TestClient, admin: User, password: str) -> None:
    headers = login(client, admin.email, password)
    data = {"name": admin.name, "email": admin.email, "active": True, "role": "admin"}
    route = f"/api/v1/users/{admin.id}"
    assert (
        client.put(route, headers=headers, json={**data, "active": False}).json()["error"]["code"]
        == "last_admin"
    )
    assert client.put(route, headers=headers, json={**data, "role": "attendant"}).status_code == 409
    with Session(get_engine()) as db:
        other = Company(name="Outra empresa")
        db.add(other)
        db.flush()
        other_user = User(
            company_id=other.id,
            **{**data, "email": f"{uuid4().hex}@outra.example.com"},
            password_hash=admin.password_hash,
        )
        db.add(other_user)
        db.commit()
        try:
            assert [row["id"] for row in client.get("/api/v1/users").json()] == [str(admin.id)]
            assert (
                client.put(f"/api/v1/users/{other_user.id}", headers=headers, json=data).status_code
                == 404
            )
            assert (
                client.put(
                    "/api/v1/company",
                    headers=headers,
                    json={
                        "name": "Inválida",
                        "email": None,
                        "phone": None,
                        "company_id": str(other.id),
                    },
                ).status_code
                == 422
            )
        finally:
            db.delete(other_user)
            db.flush()
            db.delete(other)
            db.commit()


def test_concurrent_admin_demotion_keeps_one_admin(
    client: TestClient, admin: User, password: str
) -> None:
    headers = login(client, admin.email, password)
    second = payload("Segunda Administração", "admin")
    response = client.post("/api/v1/users", headers=headers, json={**second, "password": password})
    assert response.status_code == 201

    def demote(account: dict[str, Any], actor: TestClient, csrf_headers: dict[str, str]) -> int:
        return actor.put(
            f"/api/v1/users/{account['id']}",
            headers=csrf_headers,
            json={
                "email": account["email"],
                "name": account["name"],
                "active": True,
                "role": "attendant",
            },
        ).status_code

    with TestClient(app) as second_client, ThreadPoolExecutor(max_workers=2) as pool:
        second_headers = login(second_client, second["email"], password)
        changes = (
            pool.submit(
                demote, {"id": admin.id, "name": admin.name, "email": admin.email}, client, headers
            ),
            pool.submit(demote, response.json(), second_client, second_headers),
        )
        assert sorted(change.result(timeout=10) for change in changes) == [200, 409]


def test_login_errors_are_generic_and_limited(client: TestClient, admin: User) -> None:
    wrong = token_urlsafe(24)
    missing = client.post(
        "/api/v1/auth/login",
        headers=ORIGIN,
        json={"email": f"{uuid4().hex}@oficina.example.com", "password": wrong},
    )
    for _ in range(LoginLimiter.account_limit):
        response = client.post(
            "/api/v1/auth/login", headers=ORIGIN, json={"email": admin.email, "password": wrong}
        )
        assert missing.status_code == response.status_code == 401
        assert missing.json() == response.json()
    assert (
        client.post(
            "/api/v1/auth/login",
            headers=ORIGIN,
            json={"email": admin.email.upper(), "password": wrong},
        ).status_code
        == 429
    )


def test_seed_is_idempotent_and_retains_updated_data() -> None:
    with Session(get_engine()) as db:
        try:
            assert seed_demo(db, token_urlsafe(24))
            user = db.scalars(select(User).where(User.email == DEMO_EMAIL)).one()
            digest = user.password_hash
            user.name = "Nome editado"
            db.commit()
            assert not seed_demo(db, token_urlsafe(24))
            assert user.password_hash == digest
            assert user.name == "Nome editado"
            assert (
                db.scalar(
                    select(func.count()).select_from(User).where(User.company_id == DEMO_COMPANY_ID)
                )
                == 1
            )
        finally:
            db.execute(delete(User).where(User.company_id == DEMO_COMPANY_ID))
            db.execute(delete(Company).where(Company.id == DEMO_COMPANY_ID))
            db.commit()
