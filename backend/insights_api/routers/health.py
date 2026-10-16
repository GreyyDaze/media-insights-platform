"""Health check endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import Engine

from .. import __version__
from ..cache import Cache
from ..db import ping
from ..deps import get_cache, get_engine
from ..schemas import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health(
    engine: Engine = Depends(get_engine),
    cache: Cache = Depends(get_cache),
) -> HealthResponse:
    db_ok = ping(engine)
    return HealthResponse(
        status="ok" if db_ok else "degraded",
        version=__version__,
        database=db_ok,
        cache=cache.name,
    )
