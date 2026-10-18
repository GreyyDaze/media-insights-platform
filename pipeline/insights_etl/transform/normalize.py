"""Normalize raw frames into the five warehouse tables.

Design notes
------------
* Parsing is defensive: malformed JSON is counted, not fatal.
* Referential integrity is enforced here (credits / ratings are filtered to
  title ids that actually exist), so loaders can enable foreign keys.
* Output frames are forced to the canonical contract in :mod:`insights_etl.schemas`.
"""

from __future__ import annotations

import ast
import json
import logging
import math
from dataclasses import dataclass

import pandas as pd

from ..extract.base import RawData
from ..schemas import (
    CREDITS,
    GENRES,
    RATINGS_DAILY,
    TABLES,
    TITLE_GENRES,
    TITLES,
    QualityReport,
    TableSpec,
)

log = logging.getLogger(__name__)


@dataclass
class NormalizedData:
    """The five normalized tables plus a quality report."""

    tables: dict[str, pd.DataFrame]
    report: QualityReport


# ---------------------------------------------------------------------------
# Low-level helpers
# ---------------------------------------------------------------------------
def safe_parse(value: object) -> tuple[list, bool]:
    """Parse a JSON-encoded list.

    Returns ``(items, ok)``. ``ok`` is ``False`` only when the value looks like
    it should be JSON but cannot be parsed; ``None``/empty is treated as an
    empty-but-valid list.

    Handles both strict JSON (``[{"id": 1}]``) and the single-quoted Python
    literals (``[{'id': 1}]``) that some TMDB Kaggle exports use.
    """
    if value is None:
        return [], True
    if isinstance(value, float) and math.isnan(value):
        return [], True
    if isinstance(value, list):
        return value, True
    if not isinstance(value, str):
        return [], False
    text = value.strip()
    if not text:
        return [], True
    try:
        parsed = json.loads(text)
    except (json.JSONDecodeError, ValueError):
        try:
            parsed = ast.literal_eval(text)
        except (ValueError, SyntaxError):
            return [], False
    return (parsed, True) if isinstance(parsed, list) else ([], False)


def _empty(spec: TableSpec) -> pd.DataFrame:
    return pd.DataFrame({col: pd.Series(dtype="object") for col in spec.columns})


def _first_company(value: object) -> str | None:
    items, ok = safe_parse(value)
    if ok and items and isinstance(items[0], dict):
        name = items[0].get("name")
        return str(name) if name else None
    return None


def _numeric(series: pd.Series, dtype: str) -> pd.Series:
    values = pd.to_numeric(series, errors="coerce")
    return values.astype(dtype)


# ---------------------------------------------------------------------------
# Table builders
# ---------------------------------------------------------------------------
def _clean_movies(movies: pd.DataFrame, report: QualityReport) -> pd.DataFrame:
    report.raw_movies = len(movies)
    if "id" not in movies.columns:
        raise ValueError("movies frame is missing the required 'id' column")

    df = movies.rename(columns={"id": "title_id"}).copy()

    before = len(df)
    df["title_id"] = pd.to_numeric(df["title_id"], errors="coerce")
    df = df[df["title_id"].notna()]
    report.dropped_missing_id = before - len(df)
    df["title_id"] = df["title_id"].astype("int64")

    before = len(df)
    df = df.drop_duplicates(subset="title_id", keep="last")
    report.deduped_titles = before - len(df)
    return df


def _build_titles(movies: pd.DataFrame) -> pd.DataFrame:
    # Reset the index so every derived series aligns positionally, regardless
    # of the index left behind by dedupe/filtering.
    m = movies.reset_index(drop=True)
    n = len(m)
    release = pd.to_datetime(m.get("release_date"), errors="coerce")

    def col(name: str, default: object = None) -> pd.Series:
        if name in m.columns:
            return m[name]
        return pd.Series([default] * n)

    title_text = col("title").where(col("title").notna(), col("original_title"))

    return pd.DataFrame(
        {
            "title_id": m["title_id"].astype("Int64"),
            "title": title_text.astype("string"),
            "type": col("type", "movie").astype("string"),
            "release_date": release,
            "release_year": release.dt.year.astype("Int64"),
            "budget": _numeric(col("budget", 0), "Int64"),
            "revenue": _numeric(col("revenue", 0), "Int64"),
            "rating": _numeric(col("vote_average"), "Float64"),
            "vote_count": _numeric(col("vote_count", 0), "Int64"),
            "runtime": _numeric(col("runtime", 0), "Int64"),
            "language": col("original_language").astype("string"),
            "production_company": col("production_companies").map(_first_company).astype("string"),
        }
    )


def _build_genres(movies: pd.DataFrame, report: QualityReport) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Return ``(title_genres, genres)``."""
    if "genres" not in movies.columns:
        return _empty(TABLES[TITLE_GENRES]), _empty(TABLES[GENRES])

    pairs: list[tuple[int, int]] = []
    names: dict[int, str] = {}
    bad = 0

    for title_id, raw in zip(movies["title_id"].to_numpy(), movies["genres"], strict=True):
        items, ok = safe_parse(raw)
        if not ok:
            bad += 1
            continue
        seen: set[int] = set()
        for item in items:
            if not isinstance(item, dict) or "id" not in item:
                continue
            try:
                genre_id = int(item["id"])
            except (TypeError, ValueError):
                continue
            if genre_id in seen:
                continue
            seen.add(genre_id)
            pairs.append((int(title_id), genre_id))
            name = item.get("name")
            if name:
                names.setdefault(genre_id, str(name))

    report.dropped_bad_json = bad
    title_genres = pd.DataFrame(pairs, columns=list(TABLES[TITLE_GENRES].columns))
    genres = pd.DataFrame(
        sorted(names.items()), columns=list(TABLES[GENRES].columns)
    )
    return title_genres, genres


def _build_credits(
    credits: pd.DataFrame | None,
    known_ids: set[int],
    report: QualityReport,
    credit_id_start: int = 1,
) -> pd.DataFrame:
    if credits is None or len(credits) == 0:
        return _empty(TABLES[CREDITS])

    report.raw_credits = len(credits)
    id_col = next((c for c in ("movie_id", "title_id", "id") if c in credits.columns), None)
    if id_col is None or "cast" not in credits.columns and "crew" not in credits.columns:
        return _empty(TABLES[CREDITS])

    rows: list[tuple] = []
    credit_id = credit_id_start - 1
    for title_id, cast_raw, crew_raw in zip(
        credits[id_col],
        credits.get("cast", pd.Series([None] * len(credits))),
        credits.get("crew", pd.Series([None] * len(credits))),
        strict=True,
    ):
        try:
            tid = int(title_id)
        except (TypeError, ValueError):
            continue
        if tid not in known_ids:
            continue

        cast, _ = safe_parse(cast_raw)
        for person in cast:
            if not isinstance(person, dict) or not person.get("name"):
                continue
            credit_id += 1
            rows.append((credit_id, tid, str(person["name"]), person.get("character"), "Acting"))

        crew, _ = safe_parse(crew_raw)
        for person in crew:
            if not isinstance(person, dict) or not person.get("name"):
                continue
            credit_id += 1
            rows.append(
                (credit_id, tid, str(person["name"]), person.get("job"), person.get("department"))
            )

    df = pd.DataFrame(rows, columns=list(TABLES[CREDITS].columns))
    return df


def _build_ratings(
    ratings: pd.DataFrame | None, known_ids: set[int]
) -> pd.DataFrame:
    if ratings is None or len(ratings) == 0:
        return _empty(TABLES[RATINGS_DAILY])

    df = ratings.copy()
    if "title_id" not in df.columns:
        return _empty(TABLES[RATINGS_DAILY])

    df["title_id"] = pd.to_numeric(df["title_id"], errors="coerce")
    df = df[df["title_id"].isin(known_ids)].copy()
    df["title_id"] = df["title_id"].astype("int64")

    date_col = next((c for c in ("rating_date", "date") if c in df.columns), None)
    if date_col is None:
        return _empty(TABLES[RATINGS_DAILY])
    df["rating_date"] = pd.to_datetime(df[date_col], errors="coerce").dt.strftime("%Y-%m-%d")

    df["avg_rating"] = _numeric(df.get("avg_rating", pd.Series([None] * len(df))), "Float64")
    df["vote_count"] = _numeric(df.get("vote_count", pd.Series([0] * len(df))), "Int64")

    return df[list(TABLES[RATINGS_DAILY].columns)]


# ---------------------------------------------------------------------------
# Contract enforcement
# ---------------------------------------------------------------------------
def enforce_contract(df: pd.DataFrame, spec: TableSpec) -> pd.DataFrame:
    """Force a frame to match its table spec (column order + dtypes)."""
    out = df.copy()
    for col in spec.columns:
        if col not in out.columns:
            out[col] = pd.NA
    out = out[list(spec.columns)]
    for col, dtype in spec.dtypes.items():
        try:
            if dtype in ("Int64", "Float64") and out[col].dtype == "string":
                out[col] = out[col].astype(dtype)
            else:
                out[col] = out[col].astype(dtype)
        except (TypeError, ValueError):
            out[col] = out[col].astype("object")
    return out


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
def normalize(raw: RawData, *, credit_id_start: int = 1) -> NormalizedData:
    """Turn :class:`RawData` into the five normalized warehouse tables.

    ``credit_id_start`` is the first surrogate id assigned to credits. Full
    reloads leave it at ``1``; incremental sync passes ``max(credit_id) + 1`` so
    new rows never collide with already-loaded credits.
    """
    report = QualityReport(source=raw.source)

    movies = _clean_movies(raw.movies, report)
    titles = _build_titles(movies)
    title_genres, genres = _build_genres(movies, report)

    known_ids = set(titles["title_id"].dropna().astype("int64").tolist())
    credits = _build_credits(raw.credits, known_ids, report, credit_id_start)
    ratings = _build_ratings(raw.ratings_daily, known_ids)

    report.titles = len(titles)
    report.genres = len(genres)
    report.title_genres = len(title_genres)
    report.credits = len(credits)
    report.ratings_daily = len(ratings)
    if report.dropped_bad_json:
        report.notes.append(f"{report.dropped_bad_json} movie rows had unparseable genres JSON")

    tables = {
        TITLES: enforce_contract(titles, TABLES[TITLES]),
        GENRES: enforce_contract(genres, TABLES[GENRES]),
        TITLE_GENRES: enforce_contract(title_genres, TABLES[TITLE_GENRES]),
        CREDITS: enforce_contract(credits, TABLES[CREDITS]),
        RATINGS_DAILY: enforce_contract(ratings, TABLES[RATINGS_DAILY]),
    }

    log.info(
        "Normalized: titles=%d genres=%d title_genres=%d credits=%d ratings_daily=%d",
        report.titles,
        report.genres,
        report.title_genres,
        report.credits,
        report.ratings_daily,
    )
    return NormalizedData(tables=tables, report=report)
