"""Extract layer: pull raw entertainment data from a pluggable source."""

from .base import Extractor, RawData
from .factory import build_extractor

__all__ = ["Extractor", "RawData", "build_extractor"]
