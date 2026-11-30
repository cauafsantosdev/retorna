import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)


class ErrorDetail(BaseModel):
    code: str
    message: str
    fields: dict[str, str]


class ErrorResponse(BaseModel):
    error: ErrorDetail


def error_response(
    status: int, code: str, message: str, fields: dict[str, str] | None = None
) -> JSONResponse:
    body = ErrorResponse(error=ErrorDetail(code=code, message=message, fields=fields or {}))
    return JSONResponse(
        body.model_dump(), status_code=status, headers={"Cache-Control": "no-store"}
    )


def register_error_handlers(app: FastAPI) -> None:
    """Register public error messages without reflecting inputs or database diagnostics."""

    @app.exception_handler(AppError)
    async def application_error(_: Request, exc: AppError) -> JSONResponse:
        return error_response(exc.status, exc.code, exc.message, exc.fields)

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException) -> JSONResponse:
        messages = {
            404: ("not_found", "Recurso não encontrado."),
            405: ("method_not_allowed", "Método não permitido."),
        }
        code, message = messages.get(exc.status_code, ("request_failed", "Falha na solicitação."))
        response = error_response(exc.status_code, code, message)
        if exc.headers:
            response.headers.update(exc.headers)
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        fields = {".".join(map(str, err["loc"])): "Valor inválido." for err in exc.errors()}
        return error_response(422, "validation_error", "Verifique os campos informados.", fields)

    app.add_middleware(UnexpectedErrors)


class UnexpectedErrors:
    """Prevent unhandled request exceptions from sending their details to server logs."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        started = False

        async def track_response(message: Message) -> None:
            nonlocal started
            await send(message)
            if message["type"] == "http.response.start":
                started = True

        try:
            await self.app(scope, receive, track_response)
        except Exception:
            logger.error("Falha interna ao processar a solicitação.")
            if started:
                # Abort a truncated response without passing the original error to Uvicorn.
                raise RuntimeError("Falha ao transmitir a resposta.") from None
            response = error_response(500, "internal_error", "Erro interno do serviço.")
            await response(scope, receive, send)


class AppError(Exception):
    def __init__(
        self, status: int, code: str, message: str, fields: dict[str, str] | None = None
    ) -> None:
        super().__init__(code)
        self.status = status
        self.code = code
        self.message = message
        self.fields = fields
