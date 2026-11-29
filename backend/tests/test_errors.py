from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.errors import register_error_handlers


def test_validation_and_unexpected_errors_hide_values() -> None:
    app = FastAPI()
    register_error_handlers(app)

    @app.get("/value")
    def value(count: int) -> int:
        raise RuntimeError("internal diagnostic")

    with TestClient(app, raise_server_exceptions=False) as client:
        invalid = client.get("/value", params={"count": "invalid-input"})
        assert invalid.status_code == 422
        assert invalid.json() == {
            "error": {
                "code": "validation_error",
                "message": "Verifique os campos informados.",
                "fields": {"query.count": "Valor inválido."},
            }
        }
        failure = client.get("/value", params={"count": 1})
        assert failure.status_code == 500
        assert failure.json()["error"]["code"] == "internal_error"
        assert "internal diagnostic" not in failure.text
