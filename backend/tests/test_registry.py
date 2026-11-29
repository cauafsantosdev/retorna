from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from secrets import token_urlsafe
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.models import Company, LoginSession, Role, User
from app.auth.security import COOKIE_NAME, csrf_token, session_digest
from app.db import get_engine
from app.main import app
from app.registry.models import CatalogItem, CatalogKind, Customer, Equipment
from app.registry.schemas import price_in_cents
from app.registry.seed import seed_registry

ORIGIN = "http://testserver"
CUSTOMER = {"name": "Oficina Sintética", "email": "contato@equipe.example.com"}
EQUIPMENT = {"category": "Notebook", "brand": "Via Clara", "model": "Bancada 14"}
ITEM = {"name": "Limpeza técnica", "kind": "service", "unit_price": "1.005"}


@dataclass(frozen=True)
class RegistryFixture:
    companies: tuple[UUID, UUID]
    tokens: dict[tuple[UUID, Role], str]

    def headers(self, role: Role = Role.ADMIN, company: int = 0) -> dict[str, str]:
        token = self.tokens[(self.companies[company], role)]
        return {
            "Cookie": f"{COOKIE_NAME}={token}",
            "Origin": ORIGIN,
            "X-CSRF-Token": csrf_token(token),
        }


@pytest.fixture
def registry() -> Iterator[RegistryFixture]:
    with Session(get_engine()) as db:
        companies = [Company(name="Oficina de teste"), Company(name="Outra oficina de teste")]
        db.add_all(companies)
        db.flush()
        company_ids = (companies[0].id, companies[1].id)
        tokens = {}
        for company_id in company_ids:
            for role in Role:
                user = User(
                    company_id=company_id,
                    name="Usuário de teste",
                    role=role,
                    email=f"{role}-{company_id}@teste.example.com",
                    password_hash="session-fixture",
                )
                db.add(user)
                db.flush()
                token = token_urlsafe(32)
                tokens[(company_id, role)] = token
                db.add(
                    LoginSession(
                        digest=session_digest(token),
                        user_id=user.id,
                        expires_at=datetime.now(UTC) + timedelta(hours=1),
                    )
                )
        db.commit()
    try:
        yield RegistryFixture(company_ids, tokens)
    finally:
        with Session(get_engine()) as db:
            for model in (Equipment, CatalogItem, Customer):
                db.execute(delete(model).where(model.company_id.in_(company_ids)))
            users = select(User.id).where(User.company_id.in_(company_ids))
            db.execute(delete(LoginSession).where(LoginSession.user_id.in_(users)))
            db.execute(delete(User).where(User.company_id.in_(company_ids)))
            db.execute(delete(Company).where(Company.id.in_(company_ids)))
            db.commit()


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(app) as client:
        yield client


def create(client: TestClient, path: str, data: dict[str, str], headers: dict[str, str]) -> str:
    response = client.post(f"/api/v1/{path}", json=data, headers=headers)
    assert response.status_code == 201
    record_id: str = response.json()["id"]
    return record_id


def test_customer_scope_search_pagination_and_persistence(
    client: TestClient, registry: RegistryFixture
) -> None:
    headers = registry.headers(Role.ATTENDANT)
    first = create(client, "customers", {**CUSTOMER, "name": "Bancada A 100%"}, headers)
    second = create(client, "customers", {**CUSTOMER, "name": "Bancada B 100X"}, headers)
    foreign = create(
        client,
        "customers",
        {**CUSTOMER, "name": "Bancada de outra empresa"},
        registry.headers(company=1),
    )
    assert client.get(f"/api/v1/customers/{foreign}", headers=headers).status_code == 404
    assert (
        client.put(f"/api/v1/customers/{foreign}", json=CUSTOMER, headers=headers).status_code
        == 404
    )

    for page, record_id in [(1, first), (2, second)]:
        response = client.get(
            "/api/v1/customers",
            headers=headers,
            params={"q": "bAnCaDa", "page": page, "page_size": 1},
        )
        assert response.status_code == 200
        assert response.json()["total"] == 2
        assert [row["id"] for row in response.json()["items"]] == [record_id]
    escaped = client.get("/api/v1/customers", headers=headers, params={"q": "%"}).json()
    assert [row["id"] for row in escaped["items"]] == [first]
    response = client.put(
        f"/api/v1/customers/{first}", json={**CUSTOMER, "notes": "Dado interno"}, headers=headers
    )
    assert response.status_code == 200
    assert (
        client.get(f"/api/v1/customers/{first}", headers=headers).json()["notes"] == "Dado interno"
    )
    assert client.delete(f"/api/v1/customers/{first}", headers=headers).status_code == 405


def test_equipment_association_and_archive(client: TestClient, registry: RegistryFixture) -> None:
    headers = registry.headers(Role.ATTENDANT)
    owner = create(client, "customers", CUSTOMER, headers)
    other = create(client, "customers", {**CUSTOMER, "name": "Outro cliente"}, headers)
    foreign = create(client, "customers", CUSTOMER, registry.headers(company=1))
    response = client.post(
        "/api/v1/equipment", json={**EQUIPMENT, "customer_id": foreign}, headers=headers
    )
    assert response.status_code == 404
    equipment = create(client, "equipment", {**EQUIPMENT, "customer_id": owner}, headers)
    path = f"/api/v1/equipment/{equipment}"
    assert (
        client.get(f"/api/v1/customers/{owner}/equipment/{equipment}", headers=headers).status_code
        == 200
    )
    assert (
        client.get(f"/api/v1/customers/{other}/equipment/{equipment}", headers=headers).status_code
        == 404
    )
    assert client.get(path, headers=registry.headers(company=1)).status_code == 404
    assert (
        client.put(path, json={**EQUIPMENT, "customer_id": other}, headers=headers).status_code
        == 422
    )
    assert (
        client.put(path, json={**EQUIPMENT, "identifier": "TESTE-02"}, headers=headers).status_code
        == 200
    )
    assert (
        client.get("/api/v1/equipment", params={"customer_id": other}, headers=headers).json()[
            "total"
        ]
        == 0
    )
    assert (
        client.get(
            "/api/v1/equipment", params={"customer_id": owner, "q": "teste-02"}, headers=headers
        ).json()["total"]
        == 1
    )

    customer_status = f"/api/v1/customers/{owner}/status"
    archive = {"archived": True}
    assert (
        client.put(customer_status, json=archive, headers=headers).json()["error"]["code"]
        == "active_equipment"
    )
    assert client.put(f"{path}/status", json=archive, headers=headers).status_code == 200
    assert client.put(customer_status, json=archive, headers=headers).status_code == 200
    assert client.get(path, headers=headers).json()["customer"]["id"] == owner
    assert (
        client.put(f"{path}/status", json={"archived": False}, headers=headers).status_code == 409
    )
    assert (
        client.post(
            "/api/v1/equipment", json={**EQUIPMENT, "customer_id": owner}, headers=headers
        ).status_code
        == 409
    )
    assert client.put(customer_status, json={"archived": False}, headers=headers).status_code == 200
    assert (
        client.put(f"{path}/status", json={"archived": False}, headers=headers).json()[
            "archived_at"
        ]
        is None
    )

    with Session(get_engine()) as db, pytest.raises(IntegrityError):
        db.add(Equipment(company_id=registry.companies[1], customer_id=UUID(owner), **EQUIPMENT))
        db.flush()


@pytest.mark.parametrize(
    ("value", "expected"), [("0", "0.00"), ("1.005", "1.01"), ("9999999999.994", "9999999999.99")]
)
def test_decimal_rounding(value: str, expected: str) -> None:
    assert str(price_in_cents(value)) == expected


def test_catalog_money_type_filters_and_role(client: TestClient, registry: RegistryFixture) -> None:
    admin = registry.headers()
    attendant = registry.headers(Role.ATTENDANT)
    assert client.get("/api/v1/catalog").status_code == 401
    assert (
        client.get("/api/v1/catalog", headers=registry.headers(Role.TECHNICIAN)).status_code == 403
    )
    assert client.post("/api/v1/catalog", json=ITEM, headers=attendant).status_code == 403
    invalid_prices = ["-1", "NaN", "Infinity", "1e3", "1,23", "9999999999.999", 1.005]
    for price in invalid_prices:
        response = client.post("/api/v1/catalog", json={**ITEM, "unit_price": price}, headers=admin)
        assert response.status_code == 422
        assert "body.unit_price" in response.json()["error"]["fields"]
    item = create(client, "catalog", ITEM, admin)
    path = f"/api/v1/catalog/{item}"
    assert client.get(path, headers=attendant).json()["unit_price"] == "1.01"
    assert client.get(path, headers=registry.headers(company=1)).status_code == 404
    assert client.put(path, json=ITEM, headers=attendant).status_code == 403
    assert (
        client.put(
            path, json={**ITEM, "unit_price": "178.54", "kind": "material"}, headers=admin
        ).json()["unit_price"]
        == "178.54"
    )
    assert client.get("/api/v1/catalog?kind=service", headers=attendant).json()["total"] == 0
    assert client.get("/api/v1/catalog?kind=material", headers=attendant).json()["total"] == 1
    assert client.put(f"{path}/status", json={"archived": True}, headers=admin).status_code == 200
    assert client.get("/api/v1/catalog", headers=attendant).json()["total"] == 0
    assert client.get("/api/v1/catalog?status=archived", headers=attendant).json()["total"] == 1

    with Session(get_engine()) as db, pytest.raises(IntegrityError):
        db.add(
            CatalogItem(
                company_id=registry.companies[0],
                name="Inválido",
                kind=CatalogKind.SERVICE,
                unit_price=Decimal("-0.01"),
            )
        )
        db.flush()


def test_registry_requires_permission_and_csrf(
    client: TestClient, registry: RegistryFixture
) -> None:
    technician = registry.headers(Role.TECHNICIAN)
    assert client.get("/api/v1/customers", headers=technician).status_code == 403
    assert (
        client.post(
            "/api/v1/equipment",
            json={**EQUIPMENT, "customer_id": str(registry.companies[0])},
            headers=technician,
        ).status_code
        == 403
    )
    headers = registry.headers()
    assert (
        client.post(
            "/api/v1/customers",
            json=CUSTOMER,
            headers={**headers, "Origin": "https://outra.example.com"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/customers", json=CUSTOMER, headers={**headers, "X-CSRF-Token": ""}
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/customers",
            json={**CUSTOMER, "company_id": str(registry.companies[1])},
            headers=headers,
        ).status_code
        == 422
    )


def test_seed_keeps_changes_and_relationships(registry: RegistryFixture) -> None:
    with Session(get_engine()) as db:
        company_id = registry.companies[0]
        seed_registry(db, company_id)
        customer = db.scalars(select(Customer).where(Customer.company_id == company_id)).first()
        assert customer is not None
        customer.name = "Cadastro editado"
        db.commit()
        seed_registry(db, company_id)
        assert customer.name == "Cadastro editado"
        assert (
            db.scalar(
                select(func.count()).select_from(Customer).where(Customer.company_id == company_id)
            )
            == 3
        )
        assert (
            db.scalar(
                select(func.count())
                .select_from(Equipment)
                .where(Equipment.company_id == company_id)
            )
            == 4
        )
        assert (
            db.scalar(
                select(func.count())
                .select_from(CatalogItem)
                .where(CatalogItem.company_id == company_id)
            )
            == 7
        )
