"""Download the TMDB dataset from Kaggle, then read it as local CSVs.

Requires ``KAGGLE_USERNAME``/``KAGGLE_KEY`` (see ``.env.example``) and the
optional ``kaggle`` dependency (``pip install -e ".[kaggle]"``).
"""

from __future__ import annotations

import logging
import os

from ..config import Settings
from .base import RawData
from .local_csv import LocalCsvExtractor

log = logging.getLogger(__name__)

class KaggleExtractor:
    name = "kaggle"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    @property
    def _expected(self) -> tuple[str, ...]:
        """Sentinel files; if any already exist we skip the download."""
        return (self.settings.movies_csv, self.settings.credits_csv)

    def _ensure_downloaded(self) -> None:
        raw_dir = self.settings.data_raw_dir
        raw_dir.mkdir(parents=True, exist_ok=True)
        if any((raw_dir / name).exists() for name in self._expected):
            log.info("Dataset already present in %s; skipping download.", raw_dir)
            return

        if not self.settings.has_kaggle_credentials:
            raise RuntimeError(
                "Kaggle credentials missing. Set KAGGLE_USERNAME and KAGGLE_KEY."
            )

        try:
            from kaggle.api.kaggle_api_extended import KaggleApi
        except ImportError as exc:  # pragma: no cover - depends on optional dep
            raise RuntimeError(
                'The "kaggle" package is required for ETL_SOURCE=kaggle. '
                'Install with: pip install -e ".[kaggle]"'
            ) from exc

        os.environ.setdefault("KAGGLE_USERNAME", self.settings.kaggle_username or "")
        os.environ.setdefault("KAGGLE_KEY", self.settings.kaggle_key or "")

        log.info("Downloading Kaggle dataset: %s", self.settings.kaggle_dataset)
        api = KaggleApi()
        api.authenticate()
        api.dataset_download_files(
            self.settings.kaggle_dataset, path=str(raw_dir), unzip=True, quiet=False
        )

    def extract(self) -> RawData:
        self._ensure_downloaded()
        data = LocalCsvExtractor(self.settings).extract()
        data.source = self.name
        return data
