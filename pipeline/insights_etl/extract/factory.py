"""Select an extractor based on configuration."""

from __future__ import annotations

import logging

from ..config import Settings, SourceKind
from .base import Extractor
from .kaggle import KaggleExtractor
from .local_csv import LocalCsvExtractor
from .synthetic import SyntheticExtractor

log = logging.getLogger(__name__)


def build_extractor(settings: Settings) -> Extractor:
    """Resolve the configured source into a concrete extractor.

    ``auto`` prefers, in order: local CSVs -> Kaggle download. It never falls
    back to synthetic data; use ``ETL_SOURCE=synthetic`` to request that
    explicitly.
    """
    kind = settings.etl_source

    if kind is SourceKind.LOCAL:
        return LocalCsvExtractor(settings)
    if kind is SourceKind.KAGGLE:
        return KaggleExtractor(settings)
    if kind is SourceKind.SYNTHETIC:
        return SyntheticExtractor(settings)

    # AUTO
    if settings.movies_csv_path.exists():
        log.info("ETL_SOURCE=auto -> local CSVs found at %s", settings.movies_csv_path)
        return LocalCsvExtractor(settings)
    if settings.has_kaggle_credentials:
        log.info("ETL_SOURCE=auto -> no local CSVs, using Kaggle.")
        return KaggleExtractor(settings)
    raise RuntimeError(
        "No data source available: place the dataset CSVs in "
        f"{settings.data_raw_dir}, set KAGGLE_USERNAME/KAGGLE_KEY, or run with "
        "ETL_SOURCE=synthetic."
    )
