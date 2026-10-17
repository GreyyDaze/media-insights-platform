"""Read/write the incremental-ingestion cursor in the serving database.

Using a table (rather than a file) means the local CLI and the scheduled CI job
share one cursor, and the cursor travels with the data it describes. The table
is a simple key/value store created by ``sql/ddl/postgres_schema.sql``.
"""

from __future__ import annotations

import logging
from datetime import date

from sqlalchemy import Engine, text

log = logging.getLogger(__name__)

TMDB_CURSOR_KEY = "tmdb.sync.cursor"


def get_cursor(engine: Engine, key: str = TMDB_CURSOR_KEY) -> date | None:
    """Return the stored cursor date, or ``None`` if it has never been set."""
    with engine.connect() as conn:
        row = conn.execute(
            text("SELECT value FROM sync_state WHERE key = :key"), {"key": key}
        ).first()
    if row is None:
        return None
    try:
        return date.fromisoformat(row[0])
    except ValueError:
        log.warning("Ignoring malformed cursor %r for %s", row[0], key)
        return None


def set_cursor(engine: Engine, value: date, key: str = TMDB_CURSOR_KEY) -> None:
    """Upsert the cursor date."""
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO sync_state (key, value, updated_at)
                VALUES (:key, :value, now())
                ON CONFLICT (key) DO UPDATE
                    SET value = EXCLUDED.value, updated_at = now()
                """
            ),
            {"key": key, "value": value.isoformat()},
        )
    log.info("Cursor %s set to %s", key, value)
