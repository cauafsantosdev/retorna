from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import Engine, text
from sqlalchemy.exc import SQLAlchemyError

from app.db import get_engine
from app.errors import ErrorResponse, error_response

router = APIRouter(prefix="/health", tags=["health"])


class HealthStatus(BaseModel):
    status: Literal["ok"] = "ok"


@router.get("/live")
def live(response: Response) -> HealthStatus:
    response.headers["Cache-Control"] = "no-store"
    return HealthStatus()


@router.get("/ready", response_model=HealthStatus, responses={503: {"model": ErrorResponse}})
def ready(
    response: Response, engine: Annotated[Engine, Depends(get_engine)]
) -> HealthStatus | JSONResponse:
    """Check PostgreSQL with a read-only query before accepting traffic."""
    response.headers["Cache-Control"] = "no-store"
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return error_response(503, "database_unavailable", "Serviço temporariamente indisponível.")
    return HealthStatus()
