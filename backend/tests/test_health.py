from collections.abc import Iterator

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.config import get_settings
from app.db import get_engine
from app.main import app


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(app) as client:
        yield client


def test_readiness_and_migration_use_test_database(client: TestClient) -> None:
    assert get_settings().app_env == "test"
    with get_engine().connect() as connection:
        assert connection.scalar(text("SELECT current_database()")) == "retorna_test"
        head = ScriptDirectory.from_config(Config("alembic.ini")).get_current_head()
        assert connection.scalar(text("SELECT version_num FROM alembic_version")) == head
        assert connection.scalar(text("SHOW timezone")) == "UTC"
    response = client.get("/api/v1/health/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_database_outage_keeps_liveness_and_hides_diagnostics(client: TestClient) -> None:
    unavailable = create_engine("postgresql+psycopg://127.0.0.1:1/test")
    app.dependency_overrides[get_engine] = lambda: unavailable
    try:
        live = client.get("/api/v1/health/live")
        assert live.status_code == 200
        assert live.json() == {"status": "ok"}
        ready = client.get("/api/v1/health/ready")
        assert ready.status_code == 503
        assert ready.json() == {
            "error": {
                "code": "database_unavailable",
                "message": "Serviço temporariamente indisponível.",
                "fields": {},
            }
        }
    finally:
        del app.dependency_overrides[get_engine]
        unavailable.dispose()


def test_missing_route(client: TestClient) -> None:
    response = client.get("/api/v1/missing")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
