"""PostgreSQL loader.

Uses the binary-fast ``COPY`` protocol rather than row-by-row INSERTs. The
schema is created from ``sql/ddl/postgres_schema.sql`` and the target tables
are truncated before each load so runs are idempotent.
"""

from __future__ import annotations

import io
import logging
from pathlib import Path

import pandas as pd
from sqlalchemy import create_engine

from ..config import Settings
from ..schemas import CREDITS, GENRES, RATINGS_DAILY, TABLES, TITLE_GENRES, TITLES
from ..transform.normalize import NormalizedData

log = logging.getLogger(__name__)

DEFAULT_DDL = Path(__file__).resolve().parents[3] / "sql" / "ddl" / "postgres_schema.sql"

# Insert order respects foreign keys (parents before children).
_LOAD_ORDER = (GENRES, TITLES, TITLE_GENRES, CREDITS, RATINGS_DAILY)

# Columns that must be rendered as ISO dates for the SQL DATE type.
_DATE_COLUMNS = {TITLES: ("release_date",), RATINGS_DAILY: ("rating_date",)}


def _prepare_for_copy(df: pd.DataFrame, table: str) -> pd.DataFrame:
    out = df.copy()
    for col in _DATE_COLUMNS.get(table, ()):
        if col in out.columns:
            out[col] = pd.to_datetime(out[col], errors="coerce").dt.strftime("%Y-%m-%d")
    return out


def _to_csv_buffer(df: pd.DataFrame) -> io.StringIO:
    buf = io.StringIO()
    df.to_csv(buf, sep=",", header=False, index=False, na_rep="")
    buf.seek(0)
    return buf


def load_postgres(
    data: NormalizedData,
    settings: Settings,
    ddl_path: Path | None = None,
) -> dict[str, int]:
    """Create the schema and load all tables. Returns row counts per table."""
    ddl_path = ddl_path or DEFAULT_DDL
    engine = create_engine(settings.database_url, future=True)
    counts: dict[str, int] = {}

    raw = engine.raw_connection()
    try:
        cur = raw.cursor()

        log.info("Applying DDL from %s", ddl_path)
        cur.execute(ddl_path.read_text(encoding="utf-8"))
        raw.commit()

        log.info("Truncating target tables")
        cur.execute(f"TRUNCATE {', '.join(_LOAD_ORDER)} CASCADE")
        raw.commit()

        for table in _LOAD_ORDER:
            spec = TABLES[table]
            frame = _prepare_for_copy(data.tables[table], table)
            rows = len(frame)
            counts[table] = rows

            if rows == 0:
                log.info("  %-14s 0 rows (skipped)", table)
                continue

            columns = ", ".join(spec.columns)
            copy_sql = f"COPY {table} ({columns}) FROM STDIN WITH (FORMAT csv, NULL '')"
            cur.copy_expert(copy_sql, _to_csv_buffer(frame))
            raw.commit()
            log.info("  %-14s %s rows", table, f"{rows:,}")

    finally:
        raw.close()

    return counts
