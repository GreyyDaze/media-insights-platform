"""Schema context for the NL->SQL assistant.

Two schemas share one shape:

* :data:`POSTGRES_SCHEMA` — the serving layer (small, pre-aggregated). This is
  what Ask uses by default.
* :data:`BIGQUERY_SCHEMA` — the warehouse (raw + full grain). Ask routes deep
  questions here.

Each schema provides (a) the human/LLM-readable description injected into the
prompt and (b) the machine allow-list used by the validator, so the prompt and
the guardrails cannot disagree.
"""

from __future__ import annotations

from dataclasses import dataclass

from insights_etl.analytics import VIEWS
from insights_etl.schemas import TABLES, TITLES

# Base tables (physical) + analytical views (preferred) + the convenience view.
_POSTGRES_TABLES: dict[str, tuple[str, ...]] = {
    name: spec.columns for name, spec in TABLES.items()
}
for _view in VIEWS:
    _POSTGRES_TABLES[_view.name] = _view.columns
_POSTGRES_TABLES["v_titles"] = (*TABLES[TITLES].columns, "genres")

_POSTGRES_NOTES = (
    "Read-only SELECT statements only. No INSERT/UPDATE/DELETE/DROP/DDL. "
    "budget/revenue of 0 means 'unknown'. ROI = revenue / budget. "
    "Prefer the pre-aggregated mv_* views when they already answer the question."
)

# The warehouse: raw source files + clean dimensions (full grain).
_BIGQUERY_TABLES: dict[str, tuple[str, ...]] = {
    "titles": TABLES[TITLES].columns,
    "genres": TABLES["genres"].columns,
    "title_genres": TABLES["title_genres"].columns,
    "credits": TABLES["credits"].columns,
    "raw_ratings": ("userid", "movieid", "rating", "timestamp"),
    "raw_links": ("movieid", "imdbid", "tmdbid"),
    "raw_keywords": ("id", "keywords"),
    "raw_credits": ("cast", "crew", "id"),
    "raw_movies": (
        "id", "imdb_id", "title", "original_title", "original_language",
        "budget", "revenue", "runtime", "release_date", "vote_average",
        "vote_count", "popularity", "genres", "production_companies",
        "overview", "tagline", "status",
    ),
}

_BIGQUERY_NOTES = (
    "BigQuery warehouse. Read-only SELECT statements only. "
    "Use raw_ratings (per-user grain: userid, movieid, rating, timestamp) for "
    "rating behaviour, cohorts and full-history trends. raw_movies holds the "
    "full metadata (overview, popularity, imdb_id, ...). "
    "Join raw_ratings to titles via raw_links (movieid -> tmdbid = title_id). "
    "budget/revenue of 0 means 'unknown'. Prefer BigQuery-standard SQL."
)


@dataclass(frozen=True)
class Schema:
    """One queryable schema (tables + columns + prompt notes + SQL dialect)."""

    name: str
    dialect: str
    tables: dict[str, tuple[str, ...]]
    notes: str

    def allowed_columns(self) -> set[str]:
        return {col for cols in self.tables.values() for col in cols}

    def context(self) -> str:
        lines = ["Tables and views (name: columns):"]
        for name in sorted(self.tables):
            lines.append(f"  {name}({', '.join(self.tables[name])})")
        lines.append("")
        lines.append("Notes: " + self.notes)
        return "\n".join(lines)


POSTGRES_SCHEMA = Schema(
    name="postgres",
    dialect="postgres",
    tables=_POSTGRES_TABLES,
    notes=_POSTGRES_NOTES,
)

BIGQUERY_SCHEMA = Schema(
    name="bigquery",
    dialect="bigquery",
    tables=_BIGQUERY_TABLES,
    notes=_BIGQUERY_NOTES,
)

# Backwards-compatible module-level names (Postgres serving schema).
ALLOWED_TABLES = POSTGRES_SCHEMA.tables


def allowed_columns() -> set[str]:
    """Every column name that may appear in a generated Postgres query."""
    return POSTGRES_SCHEMA.allowed_columns()


def schema_context() -> str:
    """Render the Postgres schema block embedded in the system prompt."""
    return POSTGRES_SCHEMA.context()
