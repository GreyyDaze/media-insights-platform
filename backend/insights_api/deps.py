"""FastAPI dependencies. Resources live on ``app.state`` (built at startup)."""

from __future__ import annotations

from fastapi import Request
from sqlalchemy import Engine

from .bigquery import BigQueryExecutor
from .cache import Cache
from .config import ApiSettings
from .ratelimit import RateLimiter
from .services.nl2sql import Retriever, SqlGenerator, Summarizer


def get_settings(request: Request) -> ApiSettings:
    return request.app.state.settings


def get_engine(request: Request) -> Engine:
    return request.app.state.engine


def get_cache(request: Request) -> Cache:
    return request.app.state.cache


def get_generator(request: Request) -> SqlGenerator:
    return request.app.state.generator


def get_summarizer(request: Request) -> Summarizer:
    return request.app.state.summarizer


def get_retriever(request: Request) -> Retriever | None:
    return request.app.state.retriever


def get_bigquery(request: Request) -> BigQueryExecutor | None:
    return getattr(request.app.state, "bigquery", None)


def get_rate_limiter(request: Request) -> RateLimiter | None:
    return getattr(request.app.state, "rate_limiter", None)
