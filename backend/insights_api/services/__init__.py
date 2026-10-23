"""Service layer for the API."""

from .analytics import get_coverage, get_overview, get_view

__all__ = ["get_coverage", "get_overview", "get_view"]
