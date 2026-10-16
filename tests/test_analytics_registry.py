"""Offline tests for the analytics registry and the safe query builder."""

from __future__ import annotations

import pytest
from insights_etl.analytics import VIEWS, get_view, query_view
from insights_etl.analytics.migrations import MV_DIR


def test_registry_has_eight_views():
    assert len(VIEWS) == 8


def test_view_names_and_files_are_unique():
    names = [spec.name for spec in VIEWS]
    files = [spec.file for spec in VIEWS]
    assert len(set(names)) == len(names)
    assert len(set(files)) == len(files)


def test_every_sql_file_exists_and_matches_name():
    for spec in VIEWS:
        path = MV_DIR / spec.file
        assert path.exists(), f"missing SQL file: {path}"
        body = path.read_text(encoding="utf-8").lower()
        assert "create materialized view" in body
        assert spec.name.lower() in body


def test_views_have_endpoints_and_techniques():
    for spec in VIEWS:
        assert spec.endpoint.startswith("/api/")
        assert spec.technique
        assert spec.columns
        assert set(spec.filter_columns) <= set(spec.columns)


def test_get_view_unknown_raises():
    with pytest.raises(KeyError):
        get_view("does_not_exist")


def test_query_view_rejects_unknown_filter():
    with pytest.raises(ValueError, match="not a filterable column"):
        # Validation happens before any DB access, so engine=None is fine.
        query_view(None, "mv_genre_roi", filters={"bogus": 1})  # type: ignore[arg-type]


def test_query_view_rejects_unknown_order_column():
    with pytest.raises(ValueError, match="Cannot order by"):
        query_view(None, "mv_seasonal", order_by="not_a_column")  # type: ignore[arg-type]


def test_query_view_rejects_bad_sort_direction():
    with pytest.raises(ValueError, match="Invalid sort direction"):
        query_view(None, "mv_seasonal", order_by="month sideways")  # type: ignore[arg-type]
