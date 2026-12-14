"""FastAPI application factory and entry point."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from dataclasses import dataclass

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from insights_etl.logging_setup import configure_logging
from sqlalchemy import Engine
from sqlalchemy.engine import make_url

from . import __version__
from .bigquery import BigQueryExecutor, build_bigquery_executor
from .cache import Cache, build_cache
from .config import ApiSettings, get_api_settings
from .db import build_engine
from .errors import register_exception_handlers
from .ratelimit import RateLimiter, build_rate_limiter
from .routers import analytics, ask, health
from .services.nl2sql import Retriever, SqlGenerator, Summarizer, build_client, build_retriever


def _safe_database_label(database_url: str) -> str:
    """Host/database only -- never log credentials (a URL may have no '@')."""
    try:
        url = make_url(database_url)
    except Exception:
        return "configured"
    return f"{url.host}/{url.database}" if url.host else (url.database or "configured")

log = logging.getLogger("insights_api")


@dataclass
class Runtime:
    """Concrete resources wired onto ``app.state`` at startup."""

    settings: ApiSettings
    engine: Engine
    cache: Cache
    generator: SqlGenerator
    summarizer: Summarizer
    retriever: Retriever | None
    bigquery: BigQueryExecutor | None = None
    rate_limiter: RateLimiter | None = None


def build_runtime(settings: ApiSettings) -> Runtime:
    """Build production resources, failing fast if any dependency is missing."""
    engine = build_engine(settings)
    client = build_client(settings)
    retriever = (
        build_retriever(
            backend=settings.nl2sql_retrieval_backend,
            embedding_backend=settings.nl2sql_embedding_backend,
            engine=engine,
        )
        if settings.nl2sql_rag_enabled
        else None
    )
    bigquery = build_bigquery_executor(settings) if settings.bigquery_enabled else None
    rate_limiter = build_rate_limiter(settings)
    return Runtime(
        settings=settings,
        engine=engine,
        cache=build_cache(settings),
        generator=client,
        summarizer=client,
        retriever=retriever,
        bigquery=bigquery,
        rate_limiter=rate_limiter,
    )


def create_app(runtime: Runtime | None = None) -> FastAPI:
    settings = runtime.settings if runtime is not None else get_api_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        configure_logging(settings.log_level, settings.log_format)
        rt = runtime if runtime is not None else build_runtime(settings)

        app.state.settings = rt.settings
        app.state.engine = rt.engine
        app.state.cache = rt.cache
        app.state.generator = rt.generator
        app.state.summarizer = rt.summarizer
        app.state.retriever = rt.retriever
        app.state.bigquery = rt.bigquery
        app.state.rate_limiter = rt.rate_limiter

        log.info(
            "API ready (database=%s, bigquery=%s)",
            _safe_database_label(rt.settings.database_url),
            rt.settings.bigquery_project or "disabled",
        )
        yield
        rt.engine.dispose()

    app = FastAPI(
        title="Media Insights Platform API",
        version=__version__,
        summary="Read-only analytical API over entertainment data with NL->SQL.",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.api_cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    register_exception_handlers(app)

    app.include_router(health.router, prefix="/api")
    app.include_router(analytics.router, prefix="/api")
    app.include_router(ask.router, prefix="/api")
    return app


app = create_app()


def run() -> None:
    """Console-script entry point: ``insights-api``."""
    settings = get_api_settings()
    uvicorn.run("insights_api.main:app", host=settings.api_host, port=settings.api_port)


if __name__ == "__main__":  # pragma: no cover
    run()
