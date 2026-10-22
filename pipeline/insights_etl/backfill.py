"""Backfill historical gaps in the bulk dump from the TMDB API.

The Kaggle seed stops in mid-2017; the incremental sync only follows recent
edits. This command discovers titles year by year and pushes them through the
same extract -> normalize -> upsert path as the sync, so re-running it is safe.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date

from sqlalchemy import create_engine

from .config import Settings
from .extract.tmdb import TmdbClient, TmdbSyncExtractor
from .load import apply_schema, next_credit_id, upsert_postgres
from .transform import normalize

log = logging.getLogger(__name__)

_DEFAULT_BATCH_SIZE = 200


@dataclass
class BackfillReport:
    """Outcome of one backfill run."""

    start_year: int
    end_year: int
    discovered: int = 0
    counts: dict[str, int] = field(default_factory=dict)


def collect_ids(
    client: TmdbClient,
    start_year: int,
    end_year: int,
    *,
    min_vote_count: int = 50,
) -> list[int]:
    """Discover every movie id released across ``start_year..end_year``."""
    ids: list[int] = []
    for year in range(start_year, end_year + 1):
        found = client.discover_movie_ids(
            date(year, 1, 1), date(year, 12, 31), min_vote_count=min_vote_count
        )
        log.info("  %d: %d titles", year, len(found))
        ids.extend(found)
    return sorted(set(ids))


def _chunks(items: list[int], size: int) -> Iterable[list[int]]:
    for start in range(0, len(items), size):
        yield items[start : start + size]


def backfill(
    settings: Settings,
    *,
    start_year: int,
    end_year: int | None = None,
    min_vote_count: int = 50,
    batch_size: int = _DEFAULT_BATCH_SIZE,
) -> BackfillReport:
    """Pull titles released in ``start_year..end_year`` into the warehouse."""
    if not settings.has_tmdb_config:
        raise RuntimeError(
            "TMDB_API_KEY is required to backfill. Set it in .env (see .env.example)."
        )

    last_year = end_year or date.today().year
    engine = create_engine(settings.database_url, future=True)
    apply_schema(engine)

    counts: dict[str, int] = {}
    with TmdbClient(
        settings.tmdb_api_key or "",
        base_url=settings.tmdb_base_url,
        language=settings.tmdb_language,
        timeout=settings.tmdb_timeout_seconds,
        max_retries=settings.tmdb_max_retries,
    ) as client:
        ids = collect_ids(client, start_year, last_year, min_vote_count=min_vote_count)
        log.info("Backfilling %d titles across %d..%d", len(ids), start_year, last_year)

        for index, chunk in enumerate(_chunks(ids, batch_size), start=1):
            raw = TmdbSyncExtractor(client, max_workers=8).extract(chunk, workers=8)
            data = normalize(raw, credit_id_start=next_credit_id(engine))
            written = upsert_postgres(data, settings, affected_title_ids=chunk, engine=engine)
            for table, rows in written.items():
                counts[table] = counts.get(table, 0) + rows
            done = min(index * batch_size, len(ids))
            log.info("  %d/%d titles written", done, len(ids))

    return BackfillReport(
        start_year=start_year,
        end_year=last_year,
        discovered=len(ids),
        counts=counts,
    )
