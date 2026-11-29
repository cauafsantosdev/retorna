import logging
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

from app.auth.router import router as auth_router
from app.errors import error_response, register_error_handlers
from app.evidence.router import router as evidence_router
from app.health import router
from app.orders.router import router as orders_router
from app.portal.router import router as portal_router
from app.portal.security import PRIVATE_HEADERS
from app.recurrence.router import router as recurrence_router
from app.registry.router import router as registry_router

app = FastAPI(
    title="Retorna",
    version="0.1.0",
    openapi_url="/api/v1/openapi.json",
    docs_url=None,
    redoc_url=None,
)
register_error_handlers(app)
app.include_router(router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(registry_router, prefix="/api/v1")
app.include_router(orders_router, prefix="/api/v1")
app.include_router(evidence_router, prefix="/api/v1")
app.include_router(portal_router, prefix="/api/v1")
app.include_router(recurrence_router, prefix="/api/v1")


@app.middleware("http")
async def protect_portal(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    path = request.url.path
    if not (
        path == "/api/v1/portal"
        or path.startswith("/api/v1/portal/")
        or (path.startswith("/api/v1/orders/") and path.rstrip("/").endswith("/portal-link"))
    ):
        return await call_next(request)
    try:
        response = await call_next(request)
    except Exception:
        logging.getLogger(__name__).error("Falha interna no portal de acompanhamento.")
        response = error_response(500, "internal_error", "Erro interno do serviço.")
    response.headers.update(PRIVATE_HEADERS)
    return response
