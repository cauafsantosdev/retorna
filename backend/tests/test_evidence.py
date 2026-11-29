from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from io import BytesIO
from pathlib import Path
from typing import Any, BinaryIO
from uuid import UUID

import pytest
from PIL import Image
from pypdf import PdfWriter
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from test_orders import Office
from test_orders import office as office

from app.config import get_settings
from app.evidence.models import Attachment
from app.evidence.service import pending_cleanup, try_purge
from app.evidence.storage import LocalStorage, StorageError


@pytest.fixture
def storage(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> LocalStorage:
    adapter = LocalStorage(tmp_path)
    monkeypatch.setattr("app.evidence.router.get_storage", lambda: adapter)
    return adapter


def photo(format_name: str = "JPEG") -> bytes:
    with Image.new("RGB", (12, 8), "teal") as image:
        exif = image.getexif()
        exif[0x010E] = "Metadado fictício privado"
        exif[0x0112] = 6
        output = BytesIO()
        image.save(output, format=format_name, exif=exif)
    return output.getvalue()


def pdf() -> bytes:
    output = BytesIO()
    writer = PdfWriter()
    writer.add_blank_page(width=120, height=140)
    writer.write(output)
    return output.getvalue()


def upload(
    office: Office,
    path: str,
    file: bytes,
    *,
    role: str = "technician",
    status: int = 201,
    data: dict[str, str] | None = None,
) -> dict[str, Any]:
    result = office.client.post(
        "/api/v1" + path,
        headers=office.headers[role],
        files={"file": ("../evidencia.html", file, "text/html")},
        data=data if data is not None else {"category": "diagnosis", "caption": "Bancada fictícia"},
    )
    assert result.status_code == status, result.text
    payload = result.json()
    assert isinstance(payload, dict)
    return payload


def test_gallery_privacy_removal_and_closed_order(office: Office, storage: LocalStorage) -> None:
    order, another = office.order(), office.order()
    path = f"/orders/{order['id']}/attachments"
    row = upload(office, path, photo())
    assert row["media_type"] == "image/jpeg" and not row["public"]
    assert {"object_key", "company_id", "author_id", "order_id"}.isdisjoint(row)
    item = f"{path}/{row['id']}"
    content = f"{item}/content"
    another_path = f"/orders/{another['id']}/attachments/{row['id']}"
    assert office.client.get("/api/v1" + content).status_code == 401
    office.read(content, role="foreign-admin", status=404)
    office.read(another_path + "/content", status=404)
    assert (
        office.client.delete("/api/v1" + another_path, headers=office.headers["admin"]).status_code
        == 404
    )
    office.write(another_path + "/visibility", {"public": True}, method="PUT", status=404)
    upload(office, path, photo(), role="foreign-technician", status=404)

    response = office.client.get("/api/v1" + content, headers=office.headers["technician"])
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["content-disposition"].startswith("inline;")
    assert int(response.headers["content-length"]) == len(response.content) == row["size"]
    with Image.open(BytesIO(response.content)) as sanitized:
        assert sanitized.size == (8, 12)
        assert not sanitized.getexif()
    office.write(
        item + "/visibility", {"public": True}, method="PUT", role="technician", status=403
    )
    without_csrf = {k: v for k, v in office.headers["admin"].items() if k != "X-CSRF-Token"}
    assert (
        office.client.put(
            "/api/v1" + item + "/visibility", json={"public": True}, headers=without_csrf
        ).status_code
        == 403
    )
    assert office.write(item + "/visibility", {"public": True}, method="PUT", role="attendant")[
        "public"
    ]
    assert office.client.get("/api/v1" + content).status_code == 401
    assert office.read(path)["active"][0]["public"]
    assert not office.write(item + "/visibility", {"public": False}, method="PUT")["public"]

    doc = upload(
        office, path, pdf(), data={"category": "documents", "caption": "Documento fictício"}
    )
    doc_path = path + "/" + doc["id"]
    response = office.client.get("/api/v1" + doc_path + "/content", headers=office.headers["admin"])
    assert response.headers["content-disposition"].startswith("attachment;")
    assert response.headers["content-type"] == "application/pdf"
    assert len(list(storage.root.iterdir())) == 2
    result = office.client.delete("/api/v1" + item, headers=office.headers["technician"])
    assert result.status_code == 200 and result.json()["removed_by_name"] == "Operador technician"
    replay = office.client.delete("/api/v1" + item, headers=office.headers["admin"])
    assert replay.json() == result.json()
    rows = office.read(path)
    assert rows["removed"] == [result.json()] and rows["active"] == [doc]
    office.read(content, status=404)
    assert len(list(storage.root.iterdir())) == 1
    office.write(f"/orders/{order['id']}/finish", role="technician")
    upload(office, path, photo(), status=409)
    office.write(doc_path + "/visibility", {"public": True}, method="PUT", status=409)
    assert (
        office.client.delete("/api/v1" + doc_path, headers=office.headers["admin"]).status_code
        == 409
    )
    assert office.read(path)["active"] == [doc]


def test_content_and_capacity_limits(
    office: Office, storage: LocalStorage, monkeypatch: pytest.MonkeyPatch
) -> None:
    order = office.order()
    path = f"/orders/{order['id']}/attachments"
    for rejected in (
        b"<svg></svg>",
        b"<html>teste</html>",
        b"%PDF-1.7\nNao e um PDF",
        photo()[:40],
        b"\x7fELF",
    ):
        upload(office, path, rejected, status=415)
    upload(office, path, photo(), data={"category": "unsupported"}, status=422)
    upload(office, path, photo(), data={"category": "before", "public": "true"}, status=422)
    monkeypatch.setattr(get_settings(), "max_upload_bytes", 1000)
    upload(office, path, b" " * 1001, status=413)
    result = office.client.post(
        "/api/v1" + path,
        headers={**office.headers["admin"], "Content-Type": "multipart/form-data; boundary=test"},
        content=iter([b"--test\r\n", b"x" * 20000]),
    )
    assert result.status_code == 413
    assert list(storage.root.iterdir()) == []
    for image_format, media in (("PNG", "image/png"), ("WEBP", "image/webp")):
        item = upload(office, path, photo(image_format))
        assert item["media_type"] == media

    next_order = office.order()
    next_path = f"/orders/{next_order['id']}/attachments"
    monkeypatch.setattr(get_settings(), "max_attachments_per_order", 1)

    def attempt() -> int:
        return office.client.post(
            "/api/v1" + next_path,
            headers=office.headers["admin"],
            files={"file": ("foto.jpg", photo())},
            data={"category": "before"},
        ).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        statuses = list(executor.map(lambda _: attempt(), range(2)))
    assert sorted(statuses) == [201, 409]
    assert len(office.read(next_path)["active"]) == 1


def test_storage_and_commit_failure_recovery(
    office: Office, storage: LocalStorage, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = f"/orders/{office.order()['id']}/attachments"

    with monkeypatch.context() as patch:
        patch.setattr("app.evidence.router.get_storage", lambda: LocalStorage(storage.root))
        original_put = LocalStorage.put

        def fail_after_put(
            self: LocalStorage, key: UUID, source: BinaryIO, size: int, media: str
        ) -> None:
            original_put(self, key, source, size, media)
            raise StorageError("failed after write")

        patch.setattr(LocalStorage, "put", fail_after_put)
        upload(office, path, photo(), status=503)
    assert not list(storage.root.iterdir())

    real_commit = Session.commit

    def fail_activation(db: Session) -> None:
        if any(isinstance(row, Attachment) and row.stored_at for row in db.dirty):
            raise SQLAlchemyError("activation unavailable")
        real_commit(db)

    with monkeypatch.context() as patch:
        patch.setattr(Session, "commit", fail_activation)
        upload(office, path, photo(), status=503)
    assert not list(storage.root.iterdir())
    assert office.read(path)["active"] == []

    def fail_deletion(self: LocalStorage, key: UUID) -> None:
        raise StorageError("temporary failure")

    row = upload(office, path, photo())
    with monkeypatch.context() as patch:
        patch.setattr(LocalStorage, "delete", fail_deletion)
        item = path + "/" + row["id"]
        assert (
            office.client.delete("/api/v1" + item, headers=office.headers["admin"]).status_code
            == 200
        )
        office.read(item + "/content", status=404)
    assert len(list(storage.root.iterdir())) == 1
    with Session(office.engine) as db:
        rows = pending_cleanup(db)
        assert rows == [UUID(row["id"])]
        assert try_purge(db, storage, rows[0])
        assert pending_cleanup(db) == []

    # A lost worker leaves a reservation that can be reconciled after the grace period.
    with Session(office.engine) as db:
        reserved = db.scalars(select(Attachment).where(Attachment.stored_at.is_(None))).first()
        assert reserved
        reserved.purged_at = None
        reserved.created_at = datetime.now(UTC) - timedelta(hours=2)
        db.commit()
        storage.put(reserved.object_key, BytesIO(b"trabalho interrompido"), 20, "image/jpeg")
        assert pending_cleanup(db) == [reserved.id]
        assert try_purge(db, storage, reserved.id)
    assert not list(storage.root.iterdir())
