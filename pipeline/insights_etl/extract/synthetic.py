"""Deterministic synthetic TMDB-like dataset.

Purpose: let the whole pipeline run offline (no Kaggle account, no network)
and give the test suite a reproducible fixture. It emits *raw-shaped* rows -
including JSON-encoded ``genres``/``cast``/``crew`` strings - so the transform
layer exercises the exact same code as it would on real data.
"""

from __future__ import annotations

import json
import logging

import numpy as np
import pandas as pd

from ..config import Settings
from ..schemas import TMDB_MOVIE_GENRES
from .base import RawData

log = logging.getLogger(__name__)

_LANGUAGES = ["en", "fr", "es", "de", "hi", "ja", "ko", "it", "pt", "zh"]

_CREW_JOBS: tuple[tuple[str, str], ...] = (
    ("Director", "Directing"),
    ("Writer", "Writing"),
    ("Producer", "Production"),
    ("Director of Photography", "Camera"),
    ("Editor", "Editing"),
    ("Original Music Composer", "Sound"),
)

_FIRST_NAMES = (
    "Ava", "Liam", "Mia", "Noah", "Zoe", "Ethan", "Iris", "Leo", "Nina", "Omar",
    "Priya", "Diego", "Sofia", "Kenji", "Amara", "Lucas", "Yara", "Hugo", "Elif", "Ravi",
    "Chloe", "Mateo", "Lena", "Idris", "Sana", "Theo", "Maya", "Kofi", "Rosa", "Jae",
)
_LAST_NAMES = (
    "Reyes", "Okafor", "Nakamura", "Silva", "Khan", "Muller", "Rossi", "Dubois",
    "Anders", "Costa", "Ivanov", "Haddad", "Lindqvist", "Moreau", "Tanaka", "Ahmed",
    "Fernandez", "Petrov", "Novak", "Kim",
)


def _person(rng: np.random.Generator) -> dict[str, object]:
    return {
        "id": int(rng.integers(1, 2_000_000)),
        "name": f"{rng.choice(_FIRST_NAMES)} {rng.choice(_LAST_NAMES)}",
    }


class SyntheticExtractor:
    name = "synthetic"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    # -- movies -------------------------------------------------------------
    def _movies(self, rng: np.random.Generator) -> pd.DataFrame:
        n = self.settings.synthetic_titles
        title_ids = np.arange(1, n + 1, dtype=np.int64)

        start = np.datetime64("1950-01-01")
        end = np.datetime64("2025-12-31")
        days = int((end - start).astype("timedelta64[D]").astype(int))
        offsets = rng.integers(0, days, size=n)
        release_dates = (start + offsets.astype("timedelta64[D]")).astype(str)

        budget = np.where(
            rng.random(n) < 0.15,
            0,
            (10 ** rng.normal(7.0, 0.8, size=n)).astype(np.int64),
        )
        # Revenue correlates with budget but with heavy-tailed upside.
        revenue = (budget * rng.lognormal(mean=0.25, sigma=0.6, size=n)).astype(np.int64)
        revenue[rng.random(n) < 0.1] = 0

        runtime = np.clip(rng.normal(105, 25, size=n), 60, 240).astype(np.int64)
        runtime[rng.random(n) < 0.05] = 0

        vote_average = np.clip(rng.normal(6.5, 1.2, size=n), 0, 10).round(1)
        vote_count = (10 ** rng.normal(4.0, 1.3, size=n)).astype(np.int64)
        popularity = (rng.lognormal(mean=2.0, sigma=1.0, size=n)).round(3)

        genres = [self._genres_json(rng) for _ in range(n)]
        companies = [self._companies_json(rng) for _ in range(n)]

        return pd.DataFrame(
            {
                "id": title_ids,
                "title": [f"Title {i}" for i in title_ids],
                "original_language": rng.choice(_LANGUAGES, size=n),
                "release_date": release_dates,
                "budget": budget,
                "revenue": revenue,
                "runtime": runtime,
                "vote_average": vote_average,
                "vote_count": vote_count,
                "popularity": popularity,
                "genres": genres,
                "production_companies": companies,
            }
        )

    @staticmethod
    def _genres_json(rng: np.random.Generator) -> str:
        ids = list(TMDB_MOVIE_GENRES.keys())
        k = int(rng.integers(1, 4))
        chosen = rng.choice(ids, size=k, replace=False)
        payload = [{"id": int(g), "name": TMDB_MOVIE_GENRES[int(g)]} for g in chosen]
        return json.dumps(payload)

    @staticmethod
    def _companies_json(rng: np.random.Generator) -> str:
        k = int(rng.integers(1, 3))
        companies = []
        for _ in range(k):
            # Roughly half the titles come from a small set of "major studios"
            # (so they accumulate into franchises); the rest come from a long
            # tail of mostly one-off companies (standalone).
            if rng.random() < 0.5:
                company_id = int(rng.integers(1, 40))
            else:
                company_id = int(rng.integers(1_000, 200_000))
            companies.append({"id": company_id, "name": f"Studio {company_id}"})
        return json.dumps(companies)

    # -- credits ------------------------------------------------------------
    def _credits(self, rng: np.random.Generator, movies: pd.DataFrame) -> pd.DataFrame:
        cast_col: list[str] = []
        crew_col: list[str] = []
        for _ in movies["id"]:
            cast = []
            for order in range(int(rng.integers(5, 13))):
                person = _person(rng)
                person["character"] = f"Character {order + 1}"
                person["order"] = order
                cast.append(person)
            crew = []
            for job, dept in _CREW_JOBS:
                person = _person(rng)
                person["job"] = job
                person["department"] = dept
                crew.append(person)
            cast_col.append(json.dumps(cast))
            crew_col.append(json.dumps(crew))

        return pd.DataFrame(
            {"movie_id": movies["id"].to_numpy(), "cast": cast_col, "crew": crew_col}
        )

    # -- ratings_daily ------------------------------------------------------
    def _ratings_daily(self, rng: np.random.Generator, movies: pd.DataFrame) -> pd.DataFrame | None:
        if not self.settings.synthetic_ratings_daily:
            return None

        top = movies.nlargest(min(500, len(movies)), "vote_count")
        window_days = 60
        end = np.datetime64("2025-12-31")
        dates = (end - np.arange(window_days)).astype(str)

        rows_title: list[int] = []
        rows_date: list[str] = []
        rows_rating: list[float] = []
        rows_votes: list[int] = []
        for tid, base_rating in zip(
            top["id"].to_numpy(), top["vote_average"].to_numpy(), strict=True
        ):
            ratings = np.clip(base_rating + rng.normal(0, 0.3, size=window_days), 0, 10).round(2)
            votes = rng.integers(0, 500, size=window_days)
            rows_title.extend([int(tid)] * window_days)
            rows_date.extend(dates.tolist())
            rows_rating.extend(ratings.tolist())
            rows_votes.extend(votes.tolist())

        return pd.DataFrame(
            {
                "title_id": rows_title,
                "rating_date": rows_date,
                "avg_rating": rows_rating,
                "vote_count": rows_votes,
            }
        )

    # -- public API ---------------------------------------------------------
    def extract(self) -> RawData:
        rng = np.random.default_rng(self.settings.synthetic_seed)
        log.info(
            "Generating synthetic dataset: titles=%d seed=%d",
            self.settings.synthetic_titles,
            self.settings.synthetic_seed,
        )
        movies = self._movies(rng)
        credits = self._credits(rng, movies)
        ratings = self._ratings_daily(rng, movies)
        return RawData(source=self.name, movies=movies, credits=credits, ratings_daily=ratings)
