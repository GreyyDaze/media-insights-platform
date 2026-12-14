"""Unit tests for the response cache key (offline)."""

from __future__ import annotations

from insights_api.cache import cache_key


def test_cache_key_is_order_independent_and_versioned():
    first = cache_key("/api/overview", {"year_from": 2022, "genre": None})
    second = cache_key("/api/overview", {"genre": None, "year_from": 2022})
    assert first == second
    # The version namespace must be bumped when response shapes change.
    assert first.startswith("insights:v2:")


def test_cache_key_differs_per_path_and_params():
    assert cache_key("/api/a", {}) != cache_key("/api/b", {})
    assert cache_key("/api/a", {"x": 1}) != cache_key("/api/a", {"x": 2})
