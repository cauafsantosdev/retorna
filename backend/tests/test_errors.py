from collections.abc import Iterator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.responses import StreamingResponse

from app.errors import register_error_handlers


def test_validation_and_unexpected_errors_hide_values(caplog: pytest.LogCaptureFixture) -> None:
    app = FastAPI()
    register_error_handlers(app)

    @app.get("/value")
    def value(count: int) -> int:
        raise RuntimeError("internal diagnostic")

    with TestClient(app) as client:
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
        assert "Falha interna ao processar a solicitação." in caplog.text
        assert all(record.exc_info is None for record in caplog.records)
        assert "internal diagnostic" not in caplog.text


def test_stream_failure_escapes_to_server_without_private_diagnostics() -> None:
    app = FastAPI()
    register_error_handlers(app)

    def chunks() -> Iterator[bytes]:
        yield b"partial response"
        raise OSError("private storage diagnostic")

    @app.get("/file")
    def file() -> StreamingResponse:
        return StreamingResponse(chunks())

    with TestClient(app) as client, pytest.raises(RuntimeError, match="Falha ao transmitir") as exc:
        client.get("/file")
    assert exc.value.__suppress_context__
