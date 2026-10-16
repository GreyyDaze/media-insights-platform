"""Shared types for extractors.

Every extractor returns :class:`RawData` - data that is *close to the source
format* (TMDB-style columns, JSON-encoded list columns, etc.). Normalization
into warehouse tables is the transform layer's job, not the extractor's.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

import pandas as pd


@dataclass
class RawData:
    """Container for raw frames plus provenance."""

    source: str
    movies: pd.DataFrame
    credits: pd.DataFrame | None = None
    ratings_daily: pd.DataFrame | None = None


class Extractor(Protocol):
    """Anything that can produce :class:`RawData`."""

    name: str

    def extract(self) -> RawData:  # pragma: no cover - protocol definition
        ...
