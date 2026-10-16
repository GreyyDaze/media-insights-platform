"""Data contracts for the normalized warehouse tables.

This module is the single source of truth for *what* the ETL produces:
table names, column order, and target dtypes. Both the loaders and the tests
import from here so the contract cannot drift.
"""

from __future__ import annotations

from dataclasses import dataclass, field

# --- Table names -----------------------------------------------------------
TITLES = "titles"
GENRES = "genres"
TITLE_GENRES = "title_genres"
CREDITS = "credits"
RATINGS_DAILY = "ratings_daily"

ALL_TABLES = (GENRES, TITLES, TITLE_GENRES, CREDITS, RATINGS_DAILY)


@dataclass(frozen=True)
class TableSpec:
    """Declarative contract for one output table."""

    name: str
    columns: tuple[str, ...]
    # pandas nullable dtypes, used to coerce/validate before loading.
    dtypes: dict[str, str] = field(default_factory=dict)


TABLES: dict[str, TableSpec] = {
    TITLES: TableSpec(
        name=TITLES,
        columns=(
            "title_id",
            "title",
            "type",
            "release_date",
            "release_year",
            "budget",
            "revenue",
            "rating",
            "vote_count",
            "runtime",
            "language",
            "production_company",
        ),
        dtypes={
            "title_id": "Int64",
            "title": "string",
            "type": "string",
            "release_year": "Int64",
            "budget": "Int64",
            "revenue": "Int64",
            "rating": "Float64",
            "vote_count": "Int64",
            "runtime": "Int64",
            "language": "string",
            "production_company": "string",
        },
    ),
    GENRES: TableSpec(
        name=GENRES,
        columns=("genre_id", "name"),
        dtypes={"genre_id": "Int64", "name": "string"},
    ),
    TITLE_GENRES: TableSpec(
        name=TITLE_GENRES,
        columns=("title_id", "genre_id"),
        dtypes={"title_id": "Int64", "genre_id": "Int64"},
    ),
    CREDITS: TableSpec(
        name=CREDITS,
        columns=("credit_id", "title_id", "person_name", "role", "department"),
        dtypes={
            "credit_id": "Int64",
            "title_id": "Int64",
            "person_name": "string",
            "role": "string",
            "department": "string",
        },
    ),
    RATINGS_DAILY: TableSpec(
        name=RATINGS_DAILY,
        columns=("title_id", "rating_date", "avg_rating", "vote_count"),
        dtypes={
            "title_id": "Int64",
            "rating_date": "string",  # ISO date string; cast to DATE in SQL
            "avg_rating": "Float64",
            "vote_count": "Int64",
        },
    ),
}


# --- TMDB reference data ---------------------------------------------------
# Standard TMDB movie genre ids. Used by the synthetic generator and as a
# fallback when a source row carries only a genre id without a name.
TMDB_MOVIE_GENRES: dict[int, str] = {
    28: "Action",
    12: "Adventure",
    16: "Animation",
    35: "Comedy",
    80: "Crime",
    99: "Documentary",
    18: "Drama",
    10751: "Family",
    14: "Fantasy",
    36: "History",
    27: "Horror",
    10402: "Music",
    9648: "Mystery",
    10749: "Romance",
    878: "Science Fiction",
    10770: "TV Movie",
    53: "Thriller",
    10752: "War",
    37: "Western",
}


@dataclass
class QualityReport:
    """Counts gathered during transform, surfaced to the operator."""

    source: str = ""
    raw_movies: int = 0
    raw_credits: int = 0
    dropped_missing_id: int = 0
    dropped_bad_json: int = 0
    deduped_titles: int = 0
    titles: int = 0
    genres: int = 0
    title_genres: int = 0
    credits: int = 0
    ratings_daily: int = 0
    notes: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, object]:
        return {
            "source": self.source,
            "raw_movies": self.raw_movies,
            "raw_credits": self.raw_credits,
            "dropped_missing_id": self.dropped_missing_id,
            "dropped_bad_json": self.dropped_bad_json,
            "deduped_titles": self.deduped_titles,
            "titles": self.titles,
            "genres": self.genres,
            "title_genres": self.title_genres,
            "credits": self.credits,
            "ratings_daily": self.ratings_daily,
            "notes": self.notes,
        }
