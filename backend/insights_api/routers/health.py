"""Health check endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response
from sqlalchemy import Engine

from .. import __version__
from ..cache import Cache
from ..db import ping
from ..deps import get_cache, get_engine
from ..schemas import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health(
    response: Response,
    engine: Engine = Depends(get_engine),
    cache: Cache = Depends(get_cache),
) -> HealthResponse:
    db_ok = ping(engine)
    cache_ok = cache.ping()
    ok = db_ok and cache_ok
    if not ok:
        # Docker HEALTHCHECK and uptime monitors rely on the status code.
        response.status_code = 503
    return HealthResponse(
        status="ok" if ok else "degraded",
        version=__version__,
        database=db_ok,
        cache=cache.name if cache_ok else f"{cache.name} (unreachable)",
    )
