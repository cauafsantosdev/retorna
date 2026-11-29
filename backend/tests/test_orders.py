from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from secrets import token_urlsafe
from typing import Any
from uuid import UUID, uuid4, uuid5

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.auth.models import Company, LoginSession, Role, User
from app.auth.security import COOKIE_NAME, csrf_token, session_digest
from app.db import get_db, get_engine
from app.main import app
from app.orders.seed import seed_orders
from app.registry.seed import seed_registry


@dataclass
class Office:
    client: TestClient
    engine: Engine
    company: UUID
    headers: dict[str, dict[str, str]]

    def read(self, path: str, role: str = "admin", status: int = 200) -> Any:
        result = self.client.get("/api/v1" + path, headers=self.headers[role])
        assert result.status_code == status, result.text
        return result.json()

    def write(
        self,
        path: str,
        data: Any = None,
        *,
        method: str = "POST",
        role: str = "admin",
        status: int = 200,
    ) -> dict[str, Any]:
        result = self.client.request(
            method, "/api/v1" + path, json=data, headers=self.headers[role]
        )
        assert result.status_code == status, result.text
        payload = result.json()
        assert isinstance(payload, dict)
        return payload

    def record(self, name: str) -> str:
        return str(uuid5(self.company, name))

    @property
    def equipment(self) -> dict[str, str]:
        return {
            "customer_id": self.record("customer:tecnica"),
            "equipment_id": self.record("equipment:DEMO-TEC-01"),
        }

    def quote(self) -> dict[str, Any]:
        return self.write(
            "/quotes",
            {
                **self.equipment,
                "items": [{"catalog_id": self.record("catalog:diagnostico"), "quantity": "0.101"}],
            },
            status=201,
            role="attendant",
        )

    def order(self, quote: str | None = None, **changes: Any) -> dict[str, Any]:
        return self.write(
            "/orders",
            {
                **self.equipment,
                "workflow_id": self.record("workflow:tecnica"),
                "service_id": self.record("catalog:diagnostico"),
                "without_quote": quote is None,
                "quote_id": quote,
                **changes,
            },
            status=201,
            role="attendant",
        )


@pytest.fixture
def office(monkeypatch: pytest.MonkeyPatch) -> Iterator[Office]:
    """Run real migrations in a disposable schema, including triggers and transaction locks."""
    main = get_engine()
    schema = "orders_test_" + uuid4().hex
    with main.begin() as conn:
        conn.exec_driver_sql(f"CREATE SCHEMA {schema}")
    engine = create_engine(
        main.url, connect_args={"options": f"-c search_path={schema} -c timezone=UTC"}
    )

    def sessions() -> Iterator[Session]:
        with Session(engine) as db:
            yield db

    try:
        with monkeypatch.context() as patch:
            patch.setattr("app.db.get_engine", lambda: engine)
            command.upgrade(Config("alembic.ini"), "head")
        company = uuid4()
        tokens = {}
        with Session(engine) as db:
            for tenant in (company, uuid4()):
                db.add(Company(id=tenant, name="Empresa fictícia"))
                db.flush()
                for role in Role:
                    user = User(
                        company_id=tenant,
                        name=f"Operador {role}",
                        role=role,
                        email=f"{role}-{tenant}@teste.example.com",
                        password_hash="fixture",
                    )
                    db.add(user)
                    db.flush()
                    token = token_urlsafe(32)
                    db.add(
                        LoginSession(
                            user_id=user.id,
                            digest=session_digest(token),
                            expires_at=datetime.now(UTC) + timedelta(hours=2),
                        )
                    )
                    key = role.value if tenant == company else "foreign-" + role.value
                    tokens[key] = {
                        "Cookie": f"{COOKIE_NAME}={token}",
                        "Origin": "http://testserver",
                        "X-CSRF-Token": csrf_token(token),
                    }
            db.commit()
            seed_registry(db, company)
            seed_orders(db, company)
        app.dependency_overrides[get_db] = sessions
        with TestClient(app) as client:
            yield Office(client, engine, company, tokens)
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()
        with main.begin() as conn:
            conn.exec_driver_sql(f"DROP SCHEMA {schema} CASCADE")


def test_workflow_scope_snapshot_history_and_seed(office: Office) -> None:
    with Session(office.engine) as db:
        seed_orders(db, office.company)
    assert {r["status"] for r in office.read("/orders")["items"]} == {
        "open",
        "finished",
        "canceled",
    }
    flows = office.read("/workflows")
    assert len(flows) == 3
    assert len(next(f for f in flows if f["name"] == "Oficina mecânica")["steps"]) == 8
    steps = [
        {"name": "Entrada", "public": True, "color": "#115566"},
        {"name": "Finalizado", "public": False, "color": "#234567"},
    ]
    body = {"name": "Fluxo de ensaio", "steps": steps}
    office.write("/workflows", body, role="attendant", status=403)
    office.write("/workflows", {**body, "steps": []}, status=422)
    flow = office.write("/workflows", body, status=201)
    order = office.order(workflow_id=flow["id"])
    path = "/orders/" + order["id"]
    flow_path = "/workflows/" + flow["id"]
    office.write(flow_path, {**body, "steps": list(reversed(steps))}, method="PUT")
    office.write(flow_path + "/status", {"archived": True}, method="PUT")
    assert office.read(path)["steps"] == steps
    assert flow["id"] not in [f["id"] for f in office.read("/workflows")]
    office.read(path, role="foreign-admin", status=404)
    assert office.read("/orders", role="foreign-admin")["total"] == 0
    office.write(path + "/cancel", {"reason": "Teste"}, role="technician", status=403)
    office.write(path + "/transition", {"from_step": 0, "to_step": 1, "public": True}, status=409)
    moved = office.write(
        path + "/transition",
        {"from_step": 0, "to_step": 1, "internal_note": "Conferido"},
        role="technician",
    )
    assert moved["status"] == "open" and moved["started_at"] is None
    event = moved["events"][-1]
    assert (
        event["from_step"],
        event["to_step"],
        event["actor_name"],
        event["public"],
        event["internal_note"],
    ) == (0, 1, "Operador technician", False, "Conferido")
    assert event["created_at"]
    office.write(path + "/transition", {"from_step": 0, "to_step": 1}, status=409)
    office.write(path + "/transition", {"from_step": 1, "to_step": 0, "public": True}, status=409)
    assert (
        office.read("/orders?status=open&equipment_id=" + order["equipment_id"])["items"][0]["id"]
        == order["id"]
    )
    for statement in (
        "UPDATE order_events SET public=true WHERE id=:id",
        "DELETE FROM order_events WHERE id=:id",
    ):
        with pytest.raises(DBAPIError, match="append-only"), office.engine.begin() as conn:
            conn.execute(text(statement), {"id": event["id"]})


def test_quote_prices_transaction_validation_and_roles(office: Office) -> None:
    office.write(
        "/catalog/" + office.record("catalog:diagnostico"),
        {
            "name": "Diagnóstico",
            "description": "Descrição original",
            "kind": "service",
            "unit_price": "95",
        },
        method="PUT",
    )
    quote = office.quote()
    assert quote["items"][0]["description"] == "Descrição original"
    path = "/quotes/" + quote["id"]
    assert quote["total"] == "9.60"
    original = quote["items"][0]
    line = {"catalog_id": original["catalog_id"], "quantity": "1", "unit_price": "0.01"}
    for change in (
        {"quantity": "0"},
        {"quantity": "1.0001"},
        {"unit_price": "1.001"},
        {"unit_price": "-1"},
        {"subtotal": "0"},
    ):
        office.write(path, {"items": [{**line, **change}]}, method="PUT", status=422)
    office.write(
        path, {"items": [line, {**line, "catalog_id": str(uuid4())}]}, method="PUT", status=404
    )
    assert office.read(path)["items"] == [original]
    quote = office.write(
        path, {"items": [line, {**line, "quantity": "2.5", "unit_price": "2.05"}]}, method="PUT"
    )
    assert quote["total"] == "5.14"
    office.write(path + "/send")
    office.write(path, {"items": [line]}, method="PUT", status=409)
    office.write(
        "/catalog/" + line["catalog_id"],
        {"name": "Novo preço", "kind": "service", "unit_price": "500"},
        method="PUT",
    )
    assert office.read(path)["items"] == quote["items"]
    office.read(path, role="technician", status=403)
    office.read(path, role="foreign-admin", status=404)
    office.write(path + "/decision", {"status": "approved"}, role="technician", status=403)
    assert (
        office.client.post(
            "/api/v1" + path + "/decision",
            json={"status": "approved"},
            headers={"Cookie": office.headers["admin"]["Cookie"]},
        ).status_code
        == 403
    )


def test_revision_approval_and_closed_order(office: Office) -> None:
    quote = office.quote()
    path = "/quotes/" + quote["id"]
    order = office.order(quote["id"])
    op = "/orders/" + order["id"]
    assert quote["id"] not in [r["id"] for r in office.read("/quotes?available=true")["items"]]
    office.write(path + "/send")
    for decision in ("sent", "rejected"):
        if decision == "rejected":
            rejected = office.write(path + "/decision", {"status": "rejected"})
            assert (
                rejected["decision_source"] == "manual"
                and rejected["decision_by"]
                and rejected["decision_at"]
            )
        office.write(op + "/start", status=409)
        office.write(op + "/finish", status=409)
    revision = office.write(path + "/revise", status=201)
    assert revision["version"] == 2 and revision["previous_id"] == quote["id"]
    assert revision["items"] == quote["items"] and revision["status"] == "draft"
    assert office.read(path)["successor_id"] == revision["id"]
    assert office.read(op)["quote_id"] == revision["id"]
    assert office.read(op)["events"][-1]["action"] == "quote_revised"
    office.write(path + "/revise", status=409)
    new_path = "/quotes/" + revision["id"]
    office.write(new_path + "/send")
    office.write(new_path + "/decision", {"status": "approved"})
    office.write(new_path + "/decision", {"status": "rejected"}, status=409)
    assert office.read(new_path)["can_revise"]
    assert office.write(op + "/start", role="technician")["started_at"]
    office.write(new_path + "/revise", status=409)
    assert not office.read(new_path)["can_revise"]
    office.write(
        op + "/notes",
        {"diagnosis": "Inspecionado", "due_at": "2026-12-01T14:00:00-03:00"},
        method="PUT",
    )
    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = list(
            pool.map(lambda _: office.write(op + "/finish", role="technician"), range(2))
        )
    assert all(o["status"] == "finished" for o in outcomes)
    after = office.read(op)
    assert [e["action"] for e in after["events"]].count("finished") == 1
    for action, data in (
        ("start", None),
        ("transition", {"from_step": 0, "to_step": 1}),
        ("cancel", {"reason": "Duplicado"}),
    ):
        office.write(op + "/" + action, data, status=409)
    office.write(op + "/notes", {"diagnosis": "Alterada"}, method="PUT", status=409)
    assert office.read(op) == after and after["diagnosis"] == "Inspecionado"


def test_explicit_no_quote_associations_and_competing_closure(office: Office) -> None:
    quote = office.quote()
    data = {
        **office.equipment,
        "workflow_id": office.record("workflow:tecnica"),
        "service_id": office.record("catalog:diagnostico"),
    }
    office.write("/orders", data, status=422)
    office.write("/orders", {**data, "without_quote": True, "quote_id": quote["id"]}, status=422)
    office.write(
        "/orders",
        {
            **data,
            "without_quote": False,
            "quote_id": quote["id"],
            "equipment_id": office.record("equipment:DEMO-TEC-02"),
        },
        status=409,
    )
    office.write(
        "/orders",
        {**data, "without_quote": True, "customer_id": office.record("customer:oficina")},
        status=404,
    )
    p = "/orders/" + office.order()["id"]
    office.write(p + "/cancel", {"reason": "Visita suspensa"})
    result = office.write(p + "/cancel", {"reason": "Repetida"})
    assert (
        result["status"] == "canceled"
        and result["events"][-1]["internal_note"] == "Visita suspensa"
    )
    assert len(result["events"]) == 2
    office.write(p + "/notes", {}, method="PUT", status=409)
    pending = "/orders/" + office.order()["id"]
    with ThreadPoolExecutor(max_workers=2) as pool:

        def close(action: str) -> int:
            response = office.client.post(
                "/api/v1" + pending + "/" + action,
                json={"reason": "Cancelamento"} if action == "cancel" else None,
                headers=office.headers["admin"],
            )
            return response.status_code

        assert sorted(pool.map(close, ("cancel", "finish"))) == [200, 409]
    assert len(office.read(pending)["events"]) == 2


def test_new_revision_preserves_approved_version_before_execution(office: Office) -> None:
    issued = office.quote()
    path = "/quotes/" + issued["id"]
    order = office.order(issued["id"])
    office.write(path + "/send")
    approved = office.write(path + "/decision", {"status": "approved"})
    revision = office.write(path + "/revise", status=201)
    office.write(
        "/quotes/" + revision["id"],
        {"items": [{"catalog_id": office.record("catalog:diagnostico"), "quantity": "2"}]},
        method="PUT",
    )
    original = office.read(path)
    assert original["status"] == "approved" and original["items"] == issued["items"]
    assert (
        original["total"] == issued["total"] and original["decision_at"] == approved["decision_at"]
    )
    linked = office.read("/orders/" + order["id"])
    assert linked["quote_id"] == revision["id"] and linked["quote_status"] == "draft"
    office.write("/orders/" + order["id"] + "/start", status=409)
