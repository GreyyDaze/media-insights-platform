"""Deterministic schema routing for Ask.

Not every question needs the warehouse. Simple, curated questions run against
the Postgres serving layer (fast, pre-aggregated). Questions that need the
full grain the serving layer intentionally drops — per-user rating behaviour,
keywords, or long-horizon history — route to BigQuery.

Routing is intentionally simple and explainable: a keyword trigger, no ML. When
BigQuery is not configured, everything stays on Postgres.
"""

from __future__ import annotations

from .schema import BIGQUERY_SCHEMA, POSTGRES_SCHEMA, Schema

# Phrases that require data only the warehouse holds (raw_ratings / raw_movies
# metadata / raw_keywords), or that ask for full-history rather than an
# aggregate. Kept deliberately small and legible.
_DEEP_TRIGGERS = (
    "keyword",
    "keywords",
    "user",
    "users",
    "rater",
    "raters",
    "userid",
    "per user",
    "cohort",
    "distribution",
    "history",
    "historical",
    "all-time",
    "all time",
    "over the last",
    "over the past",
    "since ",
    "decade",
    "trend",
    "trends",
    "year over year",
    "year-over-year",
    "popularity",
    "overview",
    "imdb",
)


def choose_schema(question: str, *, bigquery_enabled: bool) -> Schema:
    """Pick the schema best suited to ``question``."""
    if not bigquery_enabled:
        return POSTGRES_SCHEMA

    lowered = question.lower()
    if any(trigger in lowered for trigger in _DEEP_TRIGGERS):
        return BIGQUERY_SCHEMA
    return POSTGRES_SCHEMA
