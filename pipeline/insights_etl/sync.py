"""Incremental TMDB sync: change feed -> extract -> normalize -> upsert.

The Kaggle dump is the *bulk seed*; this is the *keep-fresh* job. It reads the
stored cursor, asks TMDB for titles changed since then (re-scanning a small
lookback window for late edits), pulls only those titles, and merges them into
PostgreSQL without touching anything else.

Idempotency: re-running the same day re-fetches the same changed titles and
upserts them by primary key, so row counts never grow from repeated runs.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy import create_engine

from .config import Settings
from .extract.tmdb import TmdbClient, TmdbSyncExtractor
from .load import apply_schema, next_credit_id, upsert_postgres
from .state import get_cursor, set_cursor
from .transform import normalize

log = logging.getLogger(__name__)

# TMDB caps the /movie/changes window at 14 days; stay one below to be safe.
_MAX_WINDOW_DAYS = 13


@dataclass
class SyncReport:
    """Outcome of one sync run, surfaced to the operator and tests."""

    start: date
    end: date
    changed: int = 0
    counts: dict[str, int] = field(default_factory=dict)

    @property
    def inserted_titles(self) -> int:
        return self.counts.get("titles", 0)


def _windows(start: date, end: date) -> Iterator[tuple[date, date]]:
    """Yield ``[start, end]`` in <=14-day slices so the change feed accepts them."""
    cursor = start
    while cursor <= end:
        stop = min(cursor + timedelta(days=_MAX_WINDOW_DAYS), end)
        yield cursor, stop
        cursor = stop + timedelta(days=1)


def _changed_movie_ids(client: TmdbClient, start: date, end: date) -> list[int]:
    ids: list[int] = []
    for window_start, window_end in _windows(start, end):
        ids.extend(client.changed_movie_ids(window_start, window_end))
    return sorted(set(ids))


def sync(
    settings: Settings,
    *,
    today: date | None = None,
    lookback_days: int | None = None,
    movie_ids: Iterable[int] | None = None,
) -> SyncReport:
    """Run one incremental sync. ``movie_ids`` bypasses the change feed (tests).

    Returns a :class:`SyncReport` and advances the stored cursor to ``today``.
    """
    if movie_ids is None and not settings.has_tmdb_config:
        raise RuntimeError(
            "TMDB_API_KEY is required to sync. Set it in .env (see .env.example)."
        )

    lookback = settings.tmdb_sync_lookback_days if lookback_days is None else lookback_days
    engine = create_engine(settings.database_url, future=True)
    apply_schema(engine)

    end = today or date.today()
    cursor = get_cursor(engine)
    start = (cursor or end) - timedelta(days=lookback)
    if start > end:  # a cursor in the future (clock skew) must not invert the range
        start = end

    with TmdbClient(
        settings.tmdb_api_key or "",
        base_url=settings.tmdb_base_url,
        language=settings.tmdb_language,
        timeout=settings.tmdb_timeout_seconds,
        max_retries=settings.tmdb_max_retries,
    ) as client:
        if movie_ids is None:
            ids = _changed_movie_ids(client, start, end)
        else:
            ids = sorted({int(i) for i in movie_ids})
        log.info("Sync window %s..%s -> %d changed titles", start, end, len(ids))

        if not ids:
            set_cursor(engine, end)
            return SyncReport(start=start, end=end, changed=0)

        raw = TmdbSyncExtractor(client).extract(ids)

    data = normalize(raw, credit_id_start=next_credit_id(engine))
    counts = upsert_postgres(data, settings, affected_title_ids=ids)
    set_cursor(engine, end)
    return SyncReport(start=start, end=end, changed=len(ids), counts=counts)
