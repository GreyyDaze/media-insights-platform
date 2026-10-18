"""Aggregate the Kaggle "The Movies Dataset" user ratings into ``ratings_daily``.

The raw ``ratings.csv`` is ~26 million rows of *individual* user votes
(``userId, movieId, rating, timestamp``). The warehouse stores a per-title daily
rollup instead: ``(title_id, rating_date, avg_rating, vote_count)``.

Two properties matter for a file this size:

* **Bounded memory** — the file is read in chunks and only the small per-day
  aggregate of each chunk is retained, never the raw frame.
* **Correct averages** — averaging chunk averages is wrong, so each chunk keeps
  ``rating_sum`` and ``count``; the final mean is ``sum / count`` across all
  chunks.
"""

from __future__ import annotations

import logging
from pathlib import Path

import pandas as pd

from ..schemas import RATINGS_DAILY, TABLES

log = logging.getLogger(__name__)

# Column aliases seen across TMDB-derived rating exports (case-insensitive).
_MOVIE_ALIASES = ("movieid", "movie_id", "title_id", "id")
_RATING_ALIASES = ("rating", "score", "avg_rating")
_TIME_ALIASES = ("timestamp", "rating_date", "date")

# links.csv (MovieLens ``movieId`` -> TMDB id) column aliases.
_LINK_MOVIE_ALIASES = ("movieid", "movie_id", "id")
_LINK_TMDB_ALIASES = ("tmdbid", "tmdb_id", "title_id")

_OUTPUT_COLUMNS = list(TABLES[RATINGS_DAILY].columns)


def _first_present(columns: dict[str, str], aliases: tuple[str, ...]) -> str | None:
    return next((columns[a] for a in aliases if a in columns), None)


def _empty() -> pd.DataFrame:
    return pd.DataFrame({col: pd.Series(dtype="object") for col in TABLES[RATINGS_DAILY].columns})


def load_movie_id_map(path: Path) -> dict[int, int]:
    """Read ``links.csv`` into a ``{movieId: tmdbId}`` map.

    The Kaggle ``ratings.csv`` is keyed by MovieLens ``movieId``; the warehouse is
    keyed by TMDB ``title_id``. ``links.csv`` is the bridge between them. Rows
    without a usable TMDB id are skipped.
    """
    if not path.exists():
        raise FileNotFoundError(f"Links CSV not found at {path}.")

    df = pd.read_csv(path, low_memory=False)
    lookup = {str(c).strip().lower(): c for c in df.columns}
    movie_col = _first_present(lookup, _LINK_MOVIE_ALIASES)
    tmdb_col = _first_present(lookup, _LINK_TMDB_ALIASES)
    if movie_col is None or tmdb_col is None:
        raise ValueError(
            f"{path.name} is missing a movieId/tmdbId column; found {list(df.columns)}"
        )

    pairs = pd.DataFrame(
        {
            "movie_id": pd.to_numeric(df[movie_col], errors="coerce"),
            "tmdb_id": pd.to_numeric(df[tmdb_col], errors="coerce"),
        }
    ).dropna()
    return {int(m): int(t) for m, t in zip(pairs["movie_id"], pairs["tmdb_id"], strict=True)}


def aggregate_user_ratings(
    path: Path,
    *,
    id_map: dict[int, int] | None = None,
    chunk_size: int = 1_000_000,
) -> pd.DataFrame:
    """Read raw user ratings and return the daily per-title rollup.

    ``id_map`` (typically from :func:`load_movie_id_map`) translates the raw
    ``movieId`` into the warehouse's TMDB ``title_id``. When omitted the raw id
    is used as-is (the offline tests key ratings directly by title).
    """
    if not path.exists():
        raise FileNotFoundError(f"Ratings CSV not found at {path}.")

    partials: list[pd.DataFrame] = []
    reader = pd.read_csv(path, chunksize=chunk_size, low_memory=False)
    for chunk in reader:
        lookup = {str(c).strip().lower(): c for c in chunk.columns}
        movie_col = _first_present(lookup, _MOVIE_ALIASES)
        rating_col = _first_present(lookup, _RATING_ALIASES)
        time_col = _first_present(lookup, _TIME_ALIASES)
        if movie_col is None or rating_col is None or time_col is None:
            raise ValueError(
                f"{path.name} is missing one of the expected columns "
                f"(movieId/rating/timestamp); found {list(chunk.columns)}"
            )

        movie_ids = pd.to_numeric(chunk[movie_col], errors="coerce")
        if id_map is not None:
            movie_ids = movie_ids.map(id_map)

        frame = pd.DataFrame(
            {
                "title_id": movie_ids,
                "rating": pd.to_numeric(chunk[rating_col], errors="coerce"),
                "ts": chunk[time_col],
            }
        ).dropna(subset=["title_id", "rating"])

        # Epoch seconds (Kaggle) or ISO strings both resolve here.
        timestamp = pd.to_numeric(frame["ts"], errors="coerce")
        if timestamp.notna().all():
            frame["rating_date"] = pd.to_datetime(timestamp, unit="s", errors="coerce")
        else:
            frame["rating_date"] = pd.to_datetime(frame["ts"], errors="coerce")
        frame = frame.dropna(subset=["rating_date"])
        if frame.empty:
            continue

        frame["rating_date"] = frame["rating_date"].dt.normalize()
        partials.append(
            frame.groupby(["title_id", "rating_date"], as_index=False).agg(
                rating_sum=("rating", "sum"), vote_count=("rating", "size")
            )
        )

    if not partials:
        return _empty()

    combined = pd.concat(partials, ignore_index=True)
    daily = combined.groupby(["title_id", "rating_date"], as_index=False).agg(
        rating_sum=("rating_sum", "sum"), vote_count=("vote_count", "sum")
    )
    daily["avg_rating"] = (daily["rating_sum"] / daily["vote_count"]).round(2)
    daily["rating_date"] = daily["rating_date"].dt.strftime("%Y-%m-%d")

    result = pd.DataFrame(
        {
            "title_id": daily["title_id"].astype("int64"),
            "rating_date": daily["rating_date"],
            "avg_rating": daily["avg_rating"],
            "vote_count": daily["vote_count"],
        }
    )
    log.info("Aggregated %d daily rating rows from %s", len(result), path)
    return result[_OUTPUT_COLUMNS]
