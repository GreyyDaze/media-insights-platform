"""FastAPI application factory and entry point."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from insights_etl.logging_setup import configure_logging

from . import __version__
from .cache import build_cache
from .config import ApiSettings, get_api_settings
from .db import build_engine
from .errors import register_exception_handlers
from .routers import analytics, ask, health
from .services.nl2sql import build_client, build_retriever

log = logging.getLogger("insights_api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings: ApiSettings = get_api_settings()
    configure_logging(settings.log_level, settings.log_format)

    app.state.settings = settings
    app.state.engine = build_engine(settings)
    app.state.cache = build_cache(settings)

    client = build_client(settings)
    app.state.generator = client
    app.state.summarizer = client
    app.state.retriever = build_retriever(
        enabled=settings.nl2sql_rag_enabled,
        backend=settings.nl2sql_retrieval_backend,
        embedding_backend=settings.nl2sql_embedding_backend,
        dim=settings.nl2sql_embedding_dim,
        engine=app.state.engine,
    )

    log.info("API ready (database=%s)", settings.database_url.split("@")[-1])
    yield
    app.state.engine.dispose()


def create_app() -> FastAPI:
    settings = get_api_settings()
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
