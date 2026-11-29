from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import pytest
from httpx2 import Response
from sqlalchemy import select
from sqlalchemy.orm import Session
from test_evidence import pdf, photo, upload
from test_evidence import storage as storage
from test_orders import Office
from test_orders import office as office

from app.evidence.models import Attachment
from app.evidence.storage import LocalStorage
from app.portal.models import PublicAccessToken
from app.portal.security import RateLimit, token_digest

PORTAL = "/api/v1/portal"
ORIGIN = "http://testserver"


def issue(office: Office, path: str, *, rotate: bool = False) -> str:
    result = office.write(path + "/portal-link", {"rotate": rotate}, role="attendant", status=201)
    assert result["url"].startswith(ORIGIN + "/acompanhar/")
    return str(result["url"]).rsplit("/", 1)[1]


def headers(token: str, origin: str = ORIGIN) -> dict[str, str]:
    return {"Authorization": "Bearer " + token, "Origin": origin}


def privacy(response: Response) -> None:
    assert "no-store" in response.headers["cache-control"]
    assert response.headers["referrer-policy"] == "no-referrer"
    assert "noindex" in response.headers["x-robots-tag"]


def test_token_lifecycle_and_roles(office: Office) -> None:
    path = "/orders/" + office.order()["id"]
    url = "/api/v1" + path + "/portal-link"
    assert office.client.get(url).status_code == 401
    office.read(path + "/portal-link", role="technician", status=403)
    office.read(path + "/portal-link", role="foreign-admin", status=404)
    office.write(path + "/portal-link", {}, role="technician", status=403)
    assert (
        office.client.post(
            url, json={}, headers={"Cookie": office.headers["admin"]["Cookie"]}
        ).status_code
        == 403
    )
    assert office.read(path + "/portal-link") == {"expires_at": None}

    first = issue(office, path)
    assert len(first) == 43
    status = office.client.get(url, headers=office.headers["admin"])
    privacy(status)
    assert set(status.json()) == {"expires_at"}
    office.write(path + "/portal-link", {}, status=409)
    with Session(office.engine) as db:
        record = db.get(PublicAccessToken, token_digest(first))
        assert record and record.expires_at - record.created_at == timedelta(days=30)
        assert record.digest != first and str(record.order_id) == path.rsplit("/", 1)[1]
        assert db.get(PublicAccessToken, first) is None
    privacy(office.client.get(PORTAL, headers=headers(first)))

    second = issue(office, path, rotate=True)
    assert second != first
    invalid = office.client.get(PORTAL, headers=headers(first))
    privacy(invalid)
    assert invalid.status_code == 404
    assert invalid.json() == office.client.get(PORTAL, headers=headers("invalid")).json()
    assert invalid.json() == office.client.get(PORTAL).json()
    assert office.client.get(PORTAL, headers=headers(second)).status_code == 200

    with Session(office.engine) as db:
        record = db.get(PublicAccessToken, token_digest(second))
        assert record is not None
        record.created_at = datetime.now(UTC) - timedelta(days=31)
        record.expires_at = record.created_at + timedelta(days=30)
        db.commit()
    assert office.client.get(PORTAL, headers=headers(second)).json() == invalid.json()
    assert office.read(path + "/portal-link") == {"expires_at": None}
    replacement = issue(office, path)
    for _ in range(2):
        revoked = office.client.delete(url, headers=office.headers["attendant"])
        privacy(revoked)
        assert revoked.status_code == 204
    assert office.client.get(PORTAL, headers=headers(replacement)).json() == invalid.json()


def test_projection_public_history_and_attachments(office: Office, storage: LocalStorage) -> None:
    steps = [
        {"name": name, "public": public, "color": "#115566"}
        for name, public in (
            ("Recepção", True),
            ("Triagem pública", True),
            ("Etapa sigilosa", False),
        )
    ]
    flow = office.write("/workflows", {"name": "Fluxo confidencial", "steps": steps}, status=201)
    order = office.order(
        workflow_id=flow["id"],
        checklist_template_id=office.record("checklist:diagnostico"),
        diagnosis="Diagnóstico confidencial",
        internal_note="Nota confidencial",
        wait_reason="Espera confidencial",
        public_note="Nota autorizada",
        instructions="Retire na recepção",
        due_at="2026-12-02T15:00:00-03:00",
    )
    path = "/orders/" + order["id"]
    token = issue(office, path)
    access = headers(token)
    office.write(
        path + "/transition",
        {
            "from_step": 0,
            "to_step": 1,
            "public": True,
            "public_note": "Triagem publicada",
            "internal_note": "Registro confidencial",
        },
        role="technician",
    )
    office.write(
        path + "/transition",
        {"from_step": 1, "to_step": 2, "public_note": "Nota de evento não publicado"},
        role="technician",
    )
    assert office.client.get(PORTAL, headers=access).json()["stage"] == "Triagem pública"
    attachments = path + "/attachments"
    shared = upload(office, attachments, photo())
    private = upload(
        office, attachments, photo(), data={"category": "before", "caption": "Foto confidencial"}
    )
    document = upload(
        office, attachments, pdf(), data={"category": "documents", "caption": "Ficha pública"}
    )
    for item in (shared, document):
        office.write(f"{attachments}/{item['id']}/visibility", {"public": True}, method="PUT")
    response = office.client.get(PORTAL, headers=access)
    privacy(response)
    data = response.json()
    assert data["number"] == order["number"] and data["company"] == "Empresa fictícia"
    assert data["stage"] == "Triagem pública" and len(data["timeline"]) == 1
    event = data["timeline"][0]
    assert set(event) == {"at", "stage", "note"} and event["note"] == "Triagem publicada"
    assert data["instructions"] == "Retire na recepção" and data["due_at"] is not None
    assert data["public_note"] == "Nota autorizada" and data["wait_reason"] == ""
    for hidden in (
        "confidencial",
        "Etapa sigilosa",
        "Operador",
        order["id"],
        order["customer_name"],
        "Nota de evento não publicado",
        shared["id"],
        token,
    ):
        assert hidden not in response.text

    assert {item["caption"] for item in data["evidence"]} == {"Bancada fictícia", "Ficha pública"}
    assert all(
        set(item) == {"reference", "category", "caption", "media_type", "created_at"}
        for item in data["evidence"]
    )
    photo_ref = next(
        item["reference"] for item in data["evidence"] if item["media_type"] == "image/jpeg"
    )
    pdf_ref = next(
        item["reference"] for item in data["evidence"] if item["media_type"] == "application/pdf"
    )
    root = PORTAL + "/attachments/"
    photo_url = f"{root}{photo_ref}/content"
    raw = office.client.get(photo_url, headers=access)
    privacy(raw)
    assert raw.status_code == 200 and raw.headers["content-type"] == "image/jpeg"
    assert raw.headers["content-disposition"] == 'inline; filename="evidencia.jpg"'
    downloaded = office.client.get(f"{root}{pdf_ref}/content", headers=access)
    privacy(downloaded)
    assert downloaded.status_code == 200 and downloaded.headers["content-disposition"].startswith(
        "attachment;"
    )
    with Session(office.engine) as db:
        private_ref = db.scalar(
            select(Attachment.public_ref).where(Attachment.id == UUID(private["id"]))
        )
    wrong = issue(office, "/orders/" + office.order()["id"])
    for url, credentials in (
        (photo_url, {}),
        (photo_url, headers(wrong)),
        (f"{root}{private_ref}/content", access),
        (f"{root}{shared['id']}/content", access),
        (f"{root}{uuid4()}/content", access),
    ):
        failure = office.client.get(url, headers=credentials)
        privacy(failure)
        assert failure.status_code == 404
    office.write(f"{attachments}/{shared['id']}/visibility", {"public": False}, method="PUT")
    assert office.client.get(photo_url, headers=access).status_code == 404
    office.write(f"{attachments}/{shared['id']}/visibility", {"public": True}, method="PUT")
    office.write(f"{attachments}/{shared['id']}", method="DELETE", role="technician")
    assert office.client.get(photo_url, headers=access).status_code == 404

    office.write(
        path + "/notes",
        {"wait_reason": "Aguardando peça", "publish_wait_reason": True},
        method="PUT",
        role="technician",
    )
    assert office.client.get(PORTAL, headers=access).json()["wait_reason"] == "Aguardando peça"


def payload(quote: dict[str, Any], outcome: str) -> dict[str, Any]:
    return {"status": outcome, "number": quote["number"], "version": quote["version"]}


def test_versioned_decisions_replay_and_execution(office: Office) -> None:
    quote = office.quote()
    quote_path = "/quotes/" + quote["id"]
    order = office.order(quote["id"])
    order_path = "/orders/" + order["id"]
    token = issue(office, order_path)
    access = headers(token)
    decision = PORTAL + "/decision"

    assert office.client.get(PORTAL, headers=access).json()["quote"] is None
    rejected = payload(quote, "rejected")
    assert office.client.post(decision, headers=access, json=rejected).status_code == 409
    office.write(quote_path + "/send")
    public = office.client.get(PORTAL, headers=access).json()["quote"]
    assert public["version"] == 1 and public["can_decide"]
    assert public["total"] == quote["total"]
    assert set(public["items"][0]) == {"description", "quantity", "unit_price", "subtotal"}
    for credentials in (
        headers(token, "https://outra.example"),
        {"Authorization": access["Authorization"]},
    ):
        assert office.client.post(decision, headers=credentials, json=rejected).status_code == 403
    assert (
        office.client.post(decision, headers=access, json={**rejected, "version": 2}).status_code
        == 409
    )

    result = office.client.post(decision, headers=access, json=rejected)
    privacy(result)
    assert result.status_code == 200 and result.json()["status"] == "rejected"
    assert office.client.post(decision, headers=access, json=rejected).json() == result.json()
    assert (
        office.client.post(decision, headers=access, json=payload(quote, "approved")).status_code
        == 409
    )
    recorded = office.read(quote_path)
    assert recorded["decision_source"] == "portal" and recorded["decision_by"] is None
    assert recorded["decision_at"] == result.json()["decision_at"]
    office.write(order_path + "/start", role="technician", status=409)
    office.write(order_path + "/finish", role="technician", status=409)

    revision = office.write(quote_path + "/revise", status=201)
    next_path = "/quotes/" + revision["id"]
    office.write(next_path + "/send")
    assert office.client.post(decision, headers=access, json=rejected).status_code == 409
    new_token = issue(office, order_path, rotate=True)
    approved = payload(revision, "approved")
    assert office.client.post(decision, headers=access, json=approved).status_code == 404
    other = issue(office, "/orders/" + office.order()["id"])
    assert office.client.post(decision, headers=headers(other), json=approved).status_code == 409
    assert (
        office.client.post(decision, headers=headers(new_token), json=approved).status_code == 200
    )
    assert office.read(order_path, role="technician")["quote_status"] == "approved"
    office.write(order_path + "/start", role="technician")
    office.write(order_path + "/finish", role="technician")
    assert (
        office.client.post(decision, headers=headers(new_token), json=approved).status_code == 200
    )
    assert office.read(quote_path)["decision_at"] == recorded["decision_at"]


def test_concurrent_manual_and_portal_outcomes(office: Office) -> None:
    quote = office.quote()
    quote_path = "/quotes/" + quote["id"]
    office.write(quote_path + "/send")
    token = issue(office, "/orders/" + office.order(quote["id"])["id"])

    def decide(outcome: str) -> int:
        if outcome == "manual":
            response = office.client.post(
                "/api/v1" + quote_path + "/decision",
                headers=office.headers["admin"],
                json={"status": "rejected"},
            )
        else:
            response = office.client.post(
                PORTAL + "/decision", headers=headers(token), json=payload(quote, "approved")
            )
        return response.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = dict(
            zip(("manual", "portal"), pool.map(decide, ("manual", "portal")), strict=True)
        )
    assert sorted(statuses.values()) == [200, 409]
    decision = office.read(quote_path)
    assert decision["decision_source"] == next(
        source for source, result in statuses.items() if result == 200
    )
    assert decision["decision_at"]


def test_validity_and_rate_limits(office: Office, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.portal.security.reads", RateLimit(per_key=2, total=4))
    monkeypatch.setattr("app.portal.security.decisions", RateLimit(per_key=1, total=2))
    quote = office.quote()
    path = "/quotes/" + quote["id"]
    office.write(
        path,
        {
            "valid_until": "2001-01-01",
            "items": [{"catalog_id": office.record("catalog:diagnostico"), "quantity": "1"}],
        },
        method="PUT",
    )
    office.write(path + "/send")
    token = issue(office, "/orders/" + office.order(quote["id"])["id"])
    access = headers(token)
    assert not office.client.get(PORTAL, headers=access).json()["quote"]["can_decide"]
    assert office.client.get(PORTAL, headers=access).status_code == 200
    limited = office.client.get(PORTAL, headers=access)
    privacy(limited)
    assert limited.status_code == 429
    decision = PORTAL + "/decision"
    assert (
        office.client.post(decision, headers=access, json=payload(quote, "approved")).status_code
        == 409
    )
    assert (
        office.client.post(decision, headers=access, json=payload(quote, "approved")).status_code
        == 429
    )
