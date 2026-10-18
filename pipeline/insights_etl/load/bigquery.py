"""BigQuery loader.

BigQuery is the analytical store of record; PostgreSQL holds the pre-aggregated
serving layer. The tables are loaded with ``WRITE_TRUNCATE`` so each run
replaces the previous snapshot. Selecting this target without ``GCP_PROJECT``
configured raises rather than silently skipping.

Requires the optional dependency: ``pip install -e ".[gcp]"``.
"""

from __future__ import annotations

import logging

import pandas as pd

from ..config import Settings
from ..schemas import CREDITS, GENRES, RATINGS_DAILY, TITLE_GENRES, TITLES
from ..transform.normalize import NormalizedData

log = logging.getLogger(__name__)

_LOAD_ORDER = (GENRES, TITLES, TITLE_GENRES, CREDITS, RATINGS_DAILY)


def _schema_defs() -> dict[str, list[tuple[str, str]]]:
    """(name, type) pairs per table, in column order."""
    return {
        TITLES: [
            ("title_id", "INT64"), ("title", "STRING"), ("type", "STRING"),
            ("release_date", "DATE"), ("release_year", "INT64"), ("budget", "INT64"),
            ("revenue", "INT64"), ("rating", "FLOAT64"), ("vote_count", "INT64"),
            ("runtime", "INT64"), ("language", "STRING"), ("production_company", "STRING"),
        ],
        GENRES: [("genre_id", "INT64"), ("name", "STRING")],
        TITLE_GENRES: [("title_id", "INT64"), ("genre_id", "INT64")],
        CREDITS: [
            ("credit_id", "INT64"), ("title_id", "INT64"),
            ("person_name", "STRING"), ("role", "STRING"), ("department", "STRING"),
        ],
        RATINGS_DAILY: [
            ("title_id", "INT64"), ("rating_date", "DATE"),
            ("avg_rating", "FLOAT64"), ("vote_count", "INT64"),
        ],
    }


def _prepare(df: pd.DataFrame, schema: list[tuple[str, str]]) -> pd.DataFrame:
    out = df.copy()
    for name, type_ in schema:
        if type_ == "DATE" and name in out.columns:
            out[name] = pd.to_datetime(out[name], errors="coerce").dt.date
    return out[list(name for name, _ in schema)]


def load_bigquery(data: NormalizedData, settings: Settings) -> dict[str, int]:
    """Load all tables into BigQuery, raising if it is not configured."""
    if not settings.has_bigquery_config:
        raise RuntimeError(
            "BigQuery target requested but GCP_PROJECT is not set."
        )

    try:
        from google.cloud import bigquery
    except ImportError as exc:  # pragma: no cover - optional dependency
        raise RuntimeError(
            'BigQuery selected but google-cloud-bigquery is not installed. '
            'Install with: pip install -e ".[gcp]"'
        ) from exc

    credentials = None
    if settings.gcp_credentials_file:
        from google.oauth2 import service_account

        credentials = service_account.Credentials.from_service_account_file(
            settings.gcp_credentials_file
        )

    client = bigquery.Client(project=settings.gcp_project, credentials=credentials)
    dataset_id = f"{settings.gcp_project}.{settings.gcp_dataset}"

    log.info("Ensuring BigQuery dataset %s exists", dataset_id)
    client.create_dataset(bigquery.Dataset(dataset_id), exists_ok=True)

    schemas = _schema_defs()
    counts: dict[str, int] = {}
    for table in _LOAD_ORDER:
        frame = _prepare(data.tables[table], schemas[table])
        counts[table] = len(frame)
        table_id = f"{dataset_id}.{table}"

        job_config = bigquery.LoadJobConfig(
            schema=[bigquery.SchemaField(name, type_) for name, type_ in schemas[table]],
            write_disposition=bigquery.WriteDisposition.WRITE_TRUNCATE,
        )
        log.info("  -> %s (%s rows)", table_id, f"{len(frame):,}")
        client.load_table_from_dataframe(frame, table_id, job_config=job_config).result()

    return counts
