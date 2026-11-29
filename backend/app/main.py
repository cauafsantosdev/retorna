from fastapi import FastAPI

from app.auth.router import router as auth_router
from app.errors import register_error_handlers
from app.evidence.router import router as evidence_router
from app.health import router
from app.orders.router import router as orders_router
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
