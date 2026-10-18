"""Read raw CSVs that already sit in ``DATA_RAW_DIR``.

This is the canonical offline path: the operator (or the Kaggle extractor)
drops the TMDB CSVs into ``data/raw`` and this extractor picks them up.
"""

from __future__ import annotations

import logging

import pandas as pd

from ..config import Settings
from .base import RawData
from .ratings import aggregate_user_ratings, load_movie_id_map

log = logging.getLogger(__name__)


class LocalCsvExtractor:
    name = "local"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def extract(self) -> RawData:
        movies_path = self.settings.movies_csv_path
        if not movies_path.exists():
            raise FileNotFoundError(
                f"Movies CSV not found at {movies_path}. "
                f"Place the dataset there or set ETL_SOURCE=synthetic."
            )
        log.info("Reading movies CSV: %s", movies_path)
        movies = pd.read_csv(movies_path, low_memory=False)

        credits = None
        credits_path = self.settings.credits_csv_path
        if credits_path.exists():
            log.info("Reading credits CSV: %s", credits_path)
            credits = pd.read_csv(credits_path, low_memory=False)
        else:
            log.warning("Credits CSV not found at %s; credits will be empty.", credits_path)

        ratings = None
        ratings_path = self.settings.ratings_csv_path
        if not self.settings.build_ratings_daily:
            log.info(
                "Skipping ratings aggregation (build_ratings_daily=False); "
                "raw per-user ratings are loaded to BigQuery as raw_ratings."
            )
        elif ratings_path.exists():
            id_map = None
            links_path = self.settings.links_csv_path
            if links_path.exists():
                log.info("Mapping ratings movieId -> TMDB id via %s", links_path)
                id_map = load_movie_id_map(links_path)
            else:
                log.warning(
                    "No links CSV at %s; assuming ratings movieId is already a TMDB id.",
                    links_path,
                )
            log.info("Aggregating user ratings CSV: %s", ratings_path)
            ratings = aggregate_user_ratings(ratings_path, id_map=id_map)
        else:
            log.info("No ratings CSV at %s; ratings_daily will be empty.", ratings_path)

        return RawData(
            source=self.name, movies=movies, credits=credits, ratings_daily=ratings
        )
