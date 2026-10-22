"""Incremental extraction from the public TMDB REST API.

This is the *keep-fresh* path: rather than re-downloading the multi-gigabyte
Kaggle dump, the scheduled job asks TMDB which titles changed since the last
run and pulls only those. The result is the same raw-shaped
:class:`~insights_etl.extract.base.RawData` the CSV extractors produce, so it
flows through the identical transform layer.

Two important real-world details are handled here, at the edge, where source
semantics belong:

* TMDB reports an unknown budget/revenue as ``0``. On a box-office dashboard a
  fake ``$0`` is worse than a null, so ``0`` is mapped to ``None`` and the
  analytics layer treats it as unknown (see ``docs/data-model.md``).
* TMDB encodes an unknown release date as an empty string; that is normalised
  to ``None`` so the transform's ``to_datetime`` handles it uniformly.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import httpx
import pandas as pd

from .base import RawData

log = logging.getLogger(__name__)

_RETRYABLE_STATUS = {429, 500, 502, 503, 504}


class TmdbError(RuntimeError):
    """Raised when the TMDB API cannot be reached or returns an error."""


def _unknown_zero(value: object) -> int | None:
    """Map TMDB's ``0`` sentinel (unknown) to ``None``."""
    try:
        number = int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    return number or None


class TmdbClient:
    """Thin, retrying wrapper around the handful of TMDB endpoints we use."""

    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = "https://api.themoviedb.org/3",
        language: str = "en-US",
        timeout: float = 30.0,
        max_retries: int = 3,
        client: httpx.Client | None = None,
    ) -> None:
        if not api_key:
            raise ValueError("A TMDB API key is required.")
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.language = language
        self.max_retries = max_retries
        self._client = client or httpx.Client(timeout=timeout)
        self._owns_client = client is None

    # -- lifecycle ----------------------------------------------------------
    def close(self) -> None:
        if self._owns_client:
            self._client.close()

    def __enter__(self) -> TmdbClient:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    # -- low level ----------------------------------------------------------
    def _get(self, path: str, params: dict[str, object] | None = None) -> dict:
        query: dict[str, object] = {"api_key": self.api_key, "language": self.language}
        if params:
            query.update(params)

        last_error: Exception | None = None
        for attempt in range(self.max_retries + 1):
            try:
                response = self._client.get(f"{self.base_url}{path}", params=query)
            except httpx.HTTPError as exc:  # network-level failure
                last_error = exc
            else:
                if response.status_code == 200:
                    return response.json()
                if response.status_code == 404:
                    return {}
                if response.status_code not in _RETRYABLE_STATUS:
                    raise TmdbError(
                        f"TMDB {path} returned {response.status_code}: {response.text[:200]}"
                    )
                last_error = TmdbError(f"TMDB {path} returned {response.status_code}")

            if attempt < self.max_retries:
                backoff = min(2**attempt, 8)
                log.warning("TMDB %s failed (%s); retrying in %ss", path, last_error, backoff)
                time.sleep(backoff)

        raise TmdbError(f"TMDB {path} failed after {self.max_retries + 1} attempts: {last_error}")

    # -- endpoints ----------------------------------------------------------
    def changed_movie_ids(self, start: date, end: date) -> list[int]:
        """Return ids of every movie changed in ``[start, end]`` (inclusive).

        Paginates the ``/movie/changes`` feed. The API caps the window at 14
        days, which callers are expected to respect via the configured lookback.
        """
        ids: list[int] = []
        page = 1
        while True:
            payload = self._get(
                "/movie/changes",
                {"start_date": start.isoformat(), "end_date": end.isoformat(), "page": page},
            )
            for item in payload.get("results", []):
                movie_id = item.get("id")
                if movie_id is not None:
                    ids.append(int(movie_id))
            total_pages = int(payload.get("total_pages", 1) or 1)
            if page >= total_pages:
                break
            page += 1
        unique = list(dict.fromkeys(ids))
        log.info("TMDB change feed: %d movies changed between %s and %s", len(unique), start, end)
        return unique

    def movie(self, movie_id: int) -> dict:
        return self._get(f"/movie/{movie_id}")

    def discover_movie_ids(
        self,
        start: date,
        end: date,
        *,
        min_vote_count: int = 50,
        max_pages: int = 500,
    ) -> list[int]:
        """Return ids of movies released in ``[start, end]`` with enough votes.

        The change feed only covers recent edits, so historical gaps (e.g. the
        years missing from a bulk dump) are filled via ``/discover/movie``,
        scoped to one release window at a time.
        """
        ids: list[int] = []
        page = 1
        while True:
            payload = self._get(
                "/discover/movie",
                {
                    "primary_release_date.gte": start.isoformat(),
                    "primary_release_date.lte": end.isoformat(),
                    "vote_count.gte": min_vote_count,
                    "include_adult": "false",
                    "sort_by": "primary_release_date.asc",
                    "page": page,
                },
            )
            for item in payload.get("results", []):
                movie_id = item.get("id")
                if movie_id is not None:
                    ids.append(int(movie_id))
            total_pages = int(payload.get("total_pages", 1) or 1)
            if page >= min(total_pages, max_pages):
                break
            page += 1
        unique = list(dict.fromkeys(ids))
        log.info(
            "TMDB discover: %d movies released %s..%s (votes >= %d)",
            len(unique),
            start,
            end,
            min_vote_count,
        )
        return unique

    def credits(self, movie_id: int) -> dict:
        return self._get(f"/movie/{movie_id}/credits")


def _movie_row(details: dict) -> dict | None:
    movie_id = details.get("id")
    if movie_id is None:
        return None
    release_date = details.get("release_date") or None
    return {
        "id": int(movie_id),
        "title": details.get("title"),
        "original_title": details.get("original_title"),
        "original_language": details.get("original_language"),
        "release_date": release_date,
        "budget": _unknown_zero(details.get("budget")),
        "revenue": _unknown_zero(details.get("revenue")),
        "runtime": details.get("runtime") or None,
        "vote_average": details.get("vote_average"),
        "vote_count": details.get("vote_count"),
        "type": "movie",
        "genres": details.get("genres") or [],
        "production_companies": details.get("production_companies") or [],
    }


class TmdbSyncExtractor:
    """Pull changed titles from the API into raw-shaped frames.

    Emits the same columns the CSV extractors do, so ``normalize`` is the only
    place that knows the warehouse shape.
    """

    name = "tmdb"

    def __init__(self, client: TmdbClient, *, max_workers: int = 1) -> None:
        self.client = client
        self.max_workers = max_workers

    def _fetch(self, movie_id: int) -> tuple[dict | None, dict]:
        details = self.client.movie(movie_id)
        row = _movie_row(details)
        if row is None:
            return None, {}
        return row, self.client.credits(movie_id)

    def extract(self, movie_ids: Iterable[int], *, workers: int | None = None) -> RawData:
        movie_rows: list[dict] = []
        credit_rows: list[dict] = []

        ids: Sequence[int] = list(dict.fromkeys(int(i) for i in movie_ids))
        limit = workers or self.max_workers
        if limit > 1:
            with ThreadPoolExecutor(max_workers=limit) as pool:
                results = list(pool.map(self._fetch, ids))
        else:
            results = [self._fetch(movie_id) for movie_id in ids]

        for movie_id, (row, credits) in zip(ids, results, strict=True):
            if row is None:
                log.warning("Skipping movie %s: no id in API response", movie_id)
                continue
            movie_rows.append(row)
            credit_rows.append(
                {
                    "movie_id": int(movie_id),
                    "cast": credits.get("cast") or [],
                    "crew": credits.get("crew") or [],
                }
            )

        movies = pd.DataFrame(movie_rows)
        credits_df = pd.DataFrame(credit_rows)
        log.info("TMDB sync extracted %d movie rows", len(movies))
        return RawData(source=self.name, movies=movies, credits=credits_df)
