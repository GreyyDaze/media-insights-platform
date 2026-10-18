"""Test doubles for the API.

These are deliberately *not* importable from the application package: the
production runtime requires Redis, an LLM key and a real data source. Tests
inject these doubles through ``create_app(runtime=...)`` or by passing them
directly to the pipeline functions.
"""

from __future__ import annotations

import json
import time
from typing import Any

from insights_api.services.nl2sql.documents import RetrievedDoc
from insights_api.services.nl2sql.generation import GeneratedQuery


class MemoryCache:
    """Tiny TTL cache standing in for Redis in tests."""

    name = "memory"

    def __init__(self, max_entries: int = 512) -> None:
        self._store: dict[str, tuple[float, str]] = {}
        self._max_entries = max_entries

    def get(self, key: str) -> Any | None:
        entry = self._store.get(key)
        if entry is None:
            return None
        expires_at, payload = entry
        if expires_at < time.monotonic():
            self._store.pop(key, None)
            return None
        return json.loads(payload)

    def set(self, key: str, value: Any, ttl_seconds: int) -> None:
        if ttl_seconds <= 0:
            return
        if len(self._store) >= self._max_entries:
            oldest = min(self._store, key=lambda k: self._store[k][0])
            self._store.pop(oldest, None)
        self._store[key] = (time.monotonic() + ttl_seconds, json.dumps(value, default=str))

    def ping(self) -> bool:
        return True


class NullRetriever:
    """Retriever that returns no context (RAG disabled)."""

    def retrieve(self, query: str, k: int = 6) -> list[RetrievedDoc]:
        return []


class HeuristicClient:
    """Deterministic, rule-based generator used to exercise the pipeline."""

    _RULES: tuple[tuple[tuple[str, ...], str], ...] = (
        (("franchise", "standalone"),
         "SELECT segment, titles, avg_rating, avg_roi "
         "FROM mv_franchise_vs_standalone ORDER BY segment"),
        (("budget", "cohort"),
         "SELECT budget_quartile, titles, avg_roi "
         "FROM mv_budget_cohorts ORDER BY budget_quartile"),
        (("season",),
         "SELECT month, releases, total_revenue, avg_roi "
         "FROM mv_seasonal ORDER BY avg_roi DESC"),
        (("market share", "share"),
         "SELECT year, genre, market_share_pct "
         "FROM mv_market_share ORDER BY year, market_share_pct DESC"),
        (("growth", "month over month", "momentum"),
         "SELECT genre, month, mom_growth_pct "
         "FROM mv_revenue_growth ORDER BY mom_growth_pct DESC"),
        (("director",),
         "SELECT director, film_index, title_id, career_avg_rating "
         "FROM mv_director_trajectory ORDER BY career_avg_rating DESC"),
        (("roi",),
         "SELECT genre, release_year, median_roi, roi_rank "
         "FROM mv_genre_roi ORDER BY median_roi DESC LIMIT 10"),
        (("top", "rating", "rated"),
         "SELECT title, release_year, rating, vote_count "
         "FROM titles ORDER BY rating DESC, vote_count DESC LIMIT 10"),
    )

    def generate(self, question: str, schema: str, context: str) -> GeneratedQuery:
        lowered = question.lower()
        for keywords, sql in self._RULES:
            if any(keyword in lowered for keyword in keywords):
                return GeneratedQuery(sql=sql)
        return GeneratedQuery(
            sql=(
                "SELECT title, release_year, rating, vote_count "
                "FROM titles ORDER BY vote_count DESC LIMIT 10"
            )
        )

    def summarize(self, question: str, columns: list[str], rows: list[list]) -> str:
        if not rows:
            return "The query returned no rows."
        head = ", ".join(f"{col}={rows[0][i]}" for i, col in enumerate(columns))
        return f"Returned {len(rows)} rows. Top result: {head}."
