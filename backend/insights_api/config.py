"""Typed configuration for the API service."""

from __future__ import annotations

import json
from functools import lru_cache
from typing import Annotated

from insights_etl.config import LogFormat
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class ApiSettings(BaseSettings):
    """All runtime knobs for the API. Loaded from env / ``.env``."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # --- Server -------------------------------------------------------------
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    api_cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:5173"]
    )

    # --- Data stores --------------------------------------------------------
    database_url: str = "postgresql+psycopg2://insights:insights@localhost:5432/insights"
    redis_url: str = "redis://localhost:6379/0"
    cache_ttl_seconds: int = Field(default=300, ge=0)

    # --- NL -> SQL assistant ------------------------------------------------
    # Ask calls an LLM and may query BigQuery; cap it per client IP.
    ask_rate_limit_enabled: bool = True
    ask_rate_limit_per_minute: int = Field(default=10, ge=0)
    openai_api_key: str | None = None
    openai_base_url: str = "https://api.openai.com/v1"
    openai_model: str = "gpt-4o-mini"
    sql_max_rows: int = Field(default=1000, ge=1)
    sql_max_subquery_depth: int = Field(default=2, ge=0)
    sql_statement_timeout_ms: int = Field(default=10_000, ge=1)

    # --- BigQuery (deep / full-grain analysis) ------------------------------
    # When ``bigquery_project`` is set the assistant can route deep questions to
    # the warehouse; otherwise Ask stays Postgres-only.
    bigquery_project: str | None = None
    bigquery_dataset: str = "media_insights"
    bigquery_credentials_file: str | None = None
    # Raw service-account JSON (for platforms without a mounted file).
    bigquery_credentials_json: str | None = None
    bigquery_max_bytes_billed: int | None = None

    # --- Retrieval (RAG over schema/glossary/examples) ----------------------
    nl2sql_rag_enabled: bool = True
    nl2sql_retrieval_backend: str = "pgvector"  # only pgvector is supported
    nl2sql_embedding_backend: str = "fastembed"  # only fastembed is supported
    nl2sql_retrieval_k: int = Field(default=6, ge=1, le=20)

    # --- Logging ------------------------------------------------------------
    log_level: str = "INFO"
    log_format: LogFormat = LogFormat.CONSOLE

    @field_validator(
        "openai_api_key",
        "bigquery_project",
        "bigquery_credentials_file",
        "bigquery_credentials_json",
        mode="before",
    )
    @classmethod
    def _blank_to_none(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("api_cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            text = value.strip()
            # Accept both "a,b" and the JSON array form used by compose/platforms.
            if text.startswith("["):
                try:
                    parsed = json.loads(text)
                except json.JSONDecodeError:
                    parsed = None
                if isinstance(parsed, list):
                    return [str(item).strip() for item in parsed if str(item).strip()]
            return [item.strip() for item in text.split(",") if item.strip()]
        return value

    @field_validator("log_level", mode="before")
    @classmethod
    def _valid_log_level(cls, value: object) -> object:
        if isinstance(value, str):
            level = value.upper()
            if level not in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
                raise ValueError(f"Invalid log level: {value!r}")
            return level
        return value

    @property
    def llm_enabled(self) -> bool:
        return self.openai_api_key is not None

    @property
    def bigquery_enabled(self) -> bool:
        return self.bigquery_project is not None


@lru_cache(maxsize=1)
def get_api_settings() -> ApiSettings:
    return ApiSettings()
