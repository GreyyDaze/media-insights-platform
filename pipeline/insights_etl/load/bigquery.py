"""BigQuery loader — the analytical warehouse of record.

Unlike the Postgres serving layer, BigQuery keeps the **full grain**: the raw
source files *and* the clean dimension tables. That lets deep, full-history
questions ("over the last 10 years, which low-budget horror films did best?")
run against data Postgres deliberately does not hold.

Layout:

* ``raw_*``        — the source CSVs, loaded as-is (movies, credits, keywords,
                     links, and the 26M-row ratings grain).
* clean dimensions — ``titles``, ``genres``, ``title_genres``, ``credits``.

``ratings_daily`` is intentionally *not* loaded: it is derivable from
``raw_ratings`` inside BigQuery and is not part of the serving layer.

Requires the optional dependency: ``pip install -e ".[gcp]"``.
"""

from __future__ import annotations

import logging

import pandas as pd

from ..config import Settings
from ..schemas import CREDITS, GENRES, TITLE_GENRES, TITLES
from ..transform.normalize import NormalizedData

log = logging.getLogger(__name__)

# Clean dimension tables loaded from the normalized frames (parents first).
_DIMENSIONS = (GENRES, TITLES, TITLE_GENRES, CREDITS)

# Raw source CSVs copied verbatim. (table name, Settings path attribute).
_RAW_FILES = (
    ("raw_movies", "movies_csv_path"),
    ("raw_credits", "credits_csv_path"),
    ("raw_keywords", "keywords_csv_path"),
    ("raw_links", "links_csv_path"),
    ("raw_ratings", "ratings_csv_path"),
)


def _schema_defs() -> dict[str, list[tuple[str, str]]]:
    """(name, type) pairs per clean dimension table, in column order."""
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
    }


def _prepare(df: pd.DataFrame, schema: list[tuple[str, str]]) -> pd.DataFrame:
    out = df.copy()
    for name, type_ in schema:
        if type_ == "DATE" and name in out.columns:
            out[name] = pd.to_datetime(out[name], errors="coerce").dt.date
    return out[list(name for name, _ in schema)]


def _gcp_client(settings: Settings):
    try:
        from google.cloud import bigquery
    except ImportError as exc:  # pragma: no cover - optional dependency
        raise RuntimeError(
            "BigQuery selected but google-cloud-bigquery is not installed. "
            'Install with: pip install -e ".[gcp]"'
        ) from exc

    credentials = None
    if settings.gcp_credentials_file:
        from google.oauth2 import service_account

        credentials = service_account.Credentials.from_service_account_file(
            settings.gcp_credentials_file
        )
    return bigquery, bigquery.Client(project=settings.gcp_project, credentials=credentials)


def _load_dimensions(client, bigquery, dataset_id: str, data: NormalizedData) -> dict[str, int]:
    schemas = _schema_defs()
    counts: dict[str, int] = {}
    for table in _DIMENSIONS:
        frame = _prepare(data.tables[table], schemas[table])
        table_id = f"{dataset_id}.{table}"
        job_config = bigquery.LoadJobConfig(
            schema=[bigquery.SchemaField(name, type_) for name, type_ in schemas[table]],
            write_disposition=bigquery.WriteDisposition.WRITE_TRUNCATE,
        )
        client.load_table_from_dataframe(frame, table_id, job_config=job_config).result()
        counts[table] = len(frame)
        log.info("  -> %s (%s rows)", table_id, f"{len(frame):,}")
    return counts


def _load_raw_files(client, bigquery, dataset_id: str, settings: Settings) -> dict[str, int]:
    counts: dict[str, int] = {}
    for table, attr in _RAW_FILES:
        path = getattr(settings, attr)
        if not path.exists():
            log.info("  raw %-14s skipped (no %s)", table, path)
            continue
        table_id = f"{dataset_id}.{table}"
        job_config = bigquery.LoadJobConfig(
            autodetect=True,
            source_format=bigquery.SourceFormat.CSV,
            skip_leading_rows=1,
            write_disposition=bigquery.WriteDisposition.WRITE_TRUNCATE,
            allow_quoted_newlines=True,
            ignore_unknown_values=True,
            max_bad_records=1000,
        )
        with path.open("rb") as handle:
            client.load_table_from_file(handle, table_id, job_config=job_config).result()
        rows = client.get_table(table_id).num_rows
        counts[table] = rows
        log.info("  -> %s (%s rows, raw)", table_id, f"{rows:,}")
    return counts


def load_bigquery(data: NormalizedData, settings: Settings) -> dict[str, int]:
    """Load the warehouse: raw source files + clean dimensions. Raises if
    BigQuery is requested but not configured."""
    if not settings.has_bigquery_config:
        raise RuntimeError("BigQuery target requested but GCP_PROJECT is not set.")

    bigquery, client = _gcp_client(settings)
    dataset_id = f"{settings.gcp_project}.{settings.gcp_dataset}"

    log.info("Ensuring BigQuery dataset %s exists", dataset_id)
    client.create_dataset(bigquery.Dataset(dataset_id), exists_ok=True)

    counts = _load_dimensions(client, bigquery, dataset_id, data)
    counts.update(_load_raw_files(client, bigquery, dataset_id, settings))
    return counts
