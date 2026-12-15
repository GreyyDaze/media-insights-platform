"""Materialized-view migrations.

Applies the SQL files registered in :mod:`insights_etl.analytics.queries` in
their declared order and reports per-view build time and row count. Every file
is self-contained (``DROP ... IF EXISTS`` then ``CREATE``) so migrations are
idempotent and safe to re-run.

DDL is executed on the raw DBAPI connection (as in the loader) because the SQL
files contain multiple statements, which the SQLAlchemy parameter layer does
not accept.
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass

from sqlalchemy import Engine

from ..paths import sql_dir
from .queries import VIEWS

log = logging.getLogger(__name__)

# pipeline/insights_etl/analytics/migrations.py -> repo root
MV_DIR = sql_dir("mv")


@dataclass
class ViewResult:
    name: str
    rows: int
    seconds: float


def create_materialized_views(engine: Engine) -> list[ViewResult]:
    """(Re)build every registered materialized view. Returns build stats."""
    results: list[ViewResult] = []
    raw = engine.raw_connection()
    try:
        cur = raw.cursor()
        for spec in VIEWS:
            sql = (MV_DIR / spec.file).read_text(encoding="utf-8")
            started = time.perf_counter()
            cur.execute(sql)
            raw.commit()
            elapsed = time.perf_counter() - started

            cur.execute(f"SELECT count(*) FROM {spec.name}")
            rows = int(cur.fetchone()[0])
            results.append(ViewResult(spec.name, rows, elapsed))
            log.info("  %-28s %8s rows  %6.2fs", spec.name, f"{rows:,}", elapsed)
    finally:
        raw.close()
    return results


def refresh_materialized_views(engine: Engine, concurrently: bool = False) -> None:
    """Refresh views in place.

    ``CONCURRENTLY`` avoids blocking readers but requires a unique index (all
    our views have one) and must run outside a transaction.
    """
    keyword = "CONCURRENTLY " if concurrently else ""
    raw = engine.raw_connection()
    try:
        if concurrently:
            # REFRESH ... CONCURRENTLY cannot run inside a transaction block.
            # The _ConnectionFairy proxy forwards attribute READS only, so
            # ``raw.autocommit = True`` would be set on the proxy, not the
            # DBAPI connection -- set it on the real driver connection.
            raw.driver_connection.autocommit = True
        cur = raw.cursor()
        for spec in VIEWS:
            log.info("Refreshing %s%s", spec.name, " (concurrently)" if concurrently else "")
            cur.execute(f"REFRESH MATERIALIZED VIEW {keyword}{spec.name}")
        if not concurrently:
            raw.commit()
    finally:
        raw.close()


def drop_materialized_views(engine: Engine) -> None:
    """Drop every registered materialized view."""
    raw = engine.raw_connection()
    try:
        cur = raw.cursor()
        for spec in VIEWS:
            cur.execute(f"DROP MATERIALIZED VIEW IF EXISTS {spec.name} CASCADE")
        raw.commit()
    finally:
        raw.close()
