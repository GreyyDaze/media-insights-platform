"""Central, typed configuration for the ETL pipeline.

All runtime knobs live here so nothing else in the codebase reads ``os.environ``
directly. Values are loaded from environment variables and, if present, a
local ``.env`` file (see ``.env.example``).
"""

from __future__ import annotations

from enum import StrEnum
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class SourceKind(StrEnum):
    """Where raw data comes from."""

    AUTO = "auto"
    LOCAL = "local"
    KAGGLE = "kaggle"
    SYNTHETIC = "synthetic"


class LoadTarget(StrEnum):
    """Which warehouse(s) to write to."""

    NONE = "none"
    POSTGRES = "postgres"
    BIGQUERY = "bigquery"
    BOTH = "both"


class LogFormat(StrEnum):
    CONSOLE = "console"
    JSON = "json"


def _empty_to_none(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


class Settings(BaseSettings):
    """Typed application settings."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # --- Source -------------------------------------------------------------
    etl_source: SourceKind = SourceKind.AUTO
    kaggle_dataset: str = "rounakbanik/the-movies-dataset"
    kaggle_username: str | None = None
    kaggle_key: str | None = None
    movies_csv: str = "movies_metadata.csv"
    credits_csv: str = "credits.csv"
    ratings_csv: str = "ratings.csv"
    links_csv: str = "links.csv"
    keywords_csv: str = "keywords.csv"

    synthetic_titles: int = Field(default=20_000, ge=1)
    synthetic_seed: int = 42
    synthetic_ratings_daily: bool = True

    # The serving layer no longer stores full-grain ratings, and the warehouse
    # keeps the raw per-user ratings instead, so ``ratings_daily`` is not
    # materialized from real CSVs. Enable only if you specifically want the
    # aggregated table.
    build_ratings_daily: bool = False

    # --- TMDB API (incremental sync) ---------------------------------------
    tmdb_api_key: str | None = None
    tmdb_base_url: str = "https://api.themoviedb.org/3"
    tmdb_language: str = "en-US"
    tmdb_sync_lookback_days: int = Field(default=3, ge=0)
    tmdb_timeout_seconds: float = Field(default=30.0, gt=0)
    tmdb_max_retries: int = Field(default=3, ge=0)

    # --- Paths --------------------------------------------------------------
    data_raw_dir: Path = Path("./data/raw")
    data_processed_dir: Path = Path("./data/processed")

    # --- Postgres -----------------------------------------------------------
    database_url: str = "postgresql+psycopg2://insights:insights@localhost:5432/insights"
    pg_load_mode: str = "copy"
    pg_chunk_size: int = Field(default=50_000, ge=1)

    # --- BigQuery -----------------------------------------------------------
    gcp_project: str | None = None
    gcp_dataset: str = "media_insights"
    gcp_credentials_file: str | None = None

    # --- Logging ------------------------------------------------------------
    log_level: str = "INFO"
    log_format: LogFormat = LogFormat.CONSOLE

    # --- Validators ---------------------------------------------------------
    @field_validator(
        "kaggle_username",
        "kaggle_key",
        "tmdb_api_key",
        "gcp_project",
        "gcp_credentials_file",
        mode="before",
    )
    @classmethod
    def _blank_to_none(cls, value: object) -> object:
        return _empty_to_none(value) if isinstance(value, str) else value

    # --- Derived helpers ----------------------------------------------------
    @property
    def movies_csv_path(self) -> Path:
        return self.data_raw_dir / self.movies_csv

    @property
    def credits_csv_path(self) -> Path:
        return self.data_raw_dir / self.credits_csv

    @property
    def ratings_csv_path(self) -> Path:
        return self.data_raw_dir / self.ratings_csv

    @property
    def links_csv_path(self) -> Path:
        return self.data_raw_dir / self.links_csv

    @property
    def keywords_csv_path(self) -> Path:
        return self.data_raw_dir / self.keywords_csv

    @property
    def has_kaggle_credentials(self) -> bool:
        return bool(self.kaggle_username and self.kaggle_key)

    @property
    def has_tmdb_config(self) -> bool:
        return bool(self.tmdb_api_key)

    @property
    def has_bigquery_config(self) -> bool:
        return self.gcp_project is not None


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Load settings once per process."""
    return Settings()
