"""Transform layer: normalize raw source data into warehouse tables."""

from .normalize import NormalizedData, normalize

__all__ = ["NormalizedData", "normalize"]
