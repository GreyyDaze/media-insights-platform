"""PostgreSQL loader.

Two write paths share one schema:

* :func:`load_postgres` — full reload. ``COPY`` into truncated tables, so it is
  idempotent and fast for the initial Kaggle bulk seed.
* :func:`upsert_postgres` — incremental. Merge only the titles a sync touched,
  keyed by primary key, so re-running the same day never creates duplicates.

Both use the binary-fast ``COPY`` protocol rather than row-by-row INSERTs.
"""

from __future__ import annotations

import io
import logging
from collections.abc import Iterable
from pathlib import Path

import pandas as pd
from sqlalchemy import Engine, create_engine

from ..config import Settings
from ..schemas import CREDITS, GENRES, TABLES, TITLE_GENRES, TITLES
from ..transform.normalize import NormalizedData

log = logging.getLogger(__name__)

DEFAULT_DDL = Path(__file__).resolve().parents[3] / "sql" / "ddl" / "postgres_schema.sql"

# Insert order respects foreign keys (parents before children). The serving
# layer deliberately omits ``ratings_daily``: it is full-grain history that
# belongs in BigQuery, not the app's database.
_LOAD_ORDER = (GENRES, TITLES, TITLE_GENRES, CREDITS)

# Primary keys as defined in sql/ddl/postgres_schema.sql.
_PRIMARY_KEYS: dict[str, tuple[str, ...]] = {
    GENRES: ("genre_id",),
    TITLES: ("title_id",),
    TITLE_GENRES: ("title_id", "genre_id"),
    CREDITS: ("credit_id",),
}

# Dimension tables are merged in place; fact tables are scoped to a title id.
_FACTS = (TITLE_GENRES, CREDITS)
_TITLE_ID = "title_id"

# Columns that must be rendered as ISO dates for the SQL DATE type.
_DATE_COLUMNS = {TITLES: ("release_date",)}


def apply_schema(engine: Engine, ddl_path: Path | None = None) -> None:
    """Apply the (idempotent) base schema DDL."""
    ddl_path = ddl_path or DEFAULT_DDL
    raw = engine.raw_connection()
    try:
        cur = raw.cursor()
        log.info("Applying DDL from %s", ddl_path)
        cur.execute(ddl_path.read_text(encoding="utf-8"))
        raw.commit()
    finally:
        raw.close()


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


def _copy_into(cur, table: str, frame: pd.DataFrame) -> None:
    columns = ", ".join(TABLES[table].columns)
    cur.copy_expert(f"COPY {table} ({columns}) FROM STDIN WITH (FORMAT csv, NULL '')",
                    _to_csv_buffer(_prepare_for_copy(frame, table)))


def _merge_dimension(cur, table: str, frame: pd.DataFrame) -> int:
    """COPY into a temp table then ``INSERT ... ON CONFLICT`` into the target."""
    if frame.empty:
        return 0
    columns = list(TABLES[table].columns)
    pk = _PRIMARY_KEYS[table]
    updatable = [c for c in columns if c not in pk]
    tmp = f"_tmp_{table}"

    column_csv = ", ".join(columns)
    cur.execute(f"DROP TABLE IF EXISTS {tmp}")
    cur.execute(f"CREATE TEMP TABLE {tmp} (LIKE {table} INCLUDING DEFAULTS)")
    cur.copy_expert(f"COPY {tmp} ({column_csv}) FROM STDIN WITH (FORMAT csv, NULL '')",
                    _to_csv_buffer(_prepare_for_copy(frame, table)))

    conflict = ", ".join(pk)
    if updatable:
        assignments = ", ".join(f"{c} = EXCLUDED.{c}" for c in updatable)
        sql = (
            f"INSERT INTO {table} ({column_csv}) SELECT {column_csv} FROM {tmp} "
            f"ON CONFLICT ({conflict}) DO UPDATE SET {assignments}"
        )
    else:
        sql = (
            f"INSERT INTO {table} ({column_csv}) SELECT {column_csv} FROM {tmp} "
            f"ON CONFLICT ({conflict}) DO NOTHING"
        )
    cur.execute(sql)
    cur.execute(f"DROP TABLE {tmp}")
    return len(frame)


def load_postgres(
    data: NormalizedData,
    settings: Settings,
    ddl_path: Path | None = None,
) -> dict[str, int]:
    """Create the schema and fully reload all tables. Returns row counts."""
    engine = create_engine(settings.database_url, future=True)
    apply_schema(engine, ddl_path)
    counts: dict[str, int] = {}

    raw = engine.raw_connection()
    try:
        cur = raw.cursor()
        log.info("Truncating target tables")
        # One transaction for truncate + all COPYs: readers either see the
        # previous data or the complete new load, never a half-empty table.
        cur.execute(f"TRUNCATE {', '.join(_LOAD_ORDER)} CASCADE")

        for table in _LOAD_ORDER:
            frame = data.tables[table]
            rows = len(frame)
            counts[table] = rows
            if rows == 0:
                log.info("  %-14s 0 rows (skipped)", table)
                continue
            _copy_into(cur, table, frame)
            log.info("  %-14s %s rows", table, f"{rows:,}")
        raw.commit()
    except Exception:
        raw.rollback()
        raise
    finally:
        raw.close()

    return counts


def next_credit_id(engine: Engine) -> int:
    """Return ``max(credit_id) + 1`` (or 1 when the table is empty)."""
    with engine.connect() as conn:
        value = conn.exec_driver_sql("SELECT COALESCE(MAX(credit_id), 0) FROM credits").scalar()
    return int(value or 0) + 1


def upsert_postgres(
    data: NormalizedData,
    settings: Settings,
    affected_title_ids: Iterable[int],
    ddl_path: Path | None = None,
    engine: Engine | None = None,
) -> dict[str, int]:
    """Merge the given titles into the warehouse. Returns row counts per table.

    Dimensions (``genres``, ``titles``) are upserted by primary key. Fact tables
    (``title_genres``, ``credits``, ``ratings_daily``) are deleted for the
    affected titles and re-inserted, which keeps them consistent even when a
    title's cast, genres or rating history changed.

    Only rows for ``affected_title_ids`` are written, so callers may pass a
    frame covering more titles than they intend to change. Pass ``engine`` to
    reuse a connection plus an already-applied schema (batch loaders).
    """
    if engine is None:
        engine = create_engine(settings.database_url, future=True)
        apply_schema(engine, ddl_path)

    affected = sorted({int(t) for t in affected_title_ids})
    counts: dict[str, int] = {table: 0 for table in _LOAD_ORDER}
    if not affected:
        return counts

    titles = data.tables[TITLES]
    titles = titles[titles[_TITLE_ID].isin(affected)]
    genres = data.tables[GENRES]

    raw = engine.raw_connection()
    try:
        cur = raw.cursor()

        # One transaction for every merge/delete/copy below: a reader never
        # sees a title with its credits deleted but not yet re-inserted.
        counts[GENRES] = _merge_dimension(cur, GENRES, genres)
        counts[TITLES] = _merge_dimension(cur, TITLES, titles)
        log.info("  merge dimensions    genres=%s titles=%s",
                 f"{counts[GENRES]:,}", f"{counts[TITLES]:,}")

        for table in _FACTS:
            cur.execute(f"DELETE FROM {table} WHERE title_id = ANY(%s)", (affected,))
            frame = data.tables[table]
            frame = frame[frame[_TITLE_ID].isin(affected)]
            counts[table] = len(frame)
            if not frame.empty:
                _copy_into(cur, table, frame)
            log.info("  refresh %-12s %s rows (titles=%d)", table, f"{len(frame):,}",
                     len(affected))
        raw.commit()
    except Exception:
        raw.rollback()
        raise
    finally:
        raw.close()

    return counts
