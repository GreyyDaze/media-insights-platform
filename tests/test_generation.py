"""Tests for the structured-output contract."""

from __future__ import annotations

import pytest
from insights_api.services.nl2sql.generation import (
    GeneratedQuery,
    GenerationError,
    parse_generated_query,
)


def test_parses_valid_json():
    query = parse_generated_query(
        '{"sql": "SELECT 1", "assumptions": ["a"], "chart_type": "bar"}'
    )
    assert query == GeneratedQuery(sql="SELECT 1", assumptions=["a"], chart_type="bar")


def test_strips_code_fences():
    raw = '```json\n{"sql": "SELECT 1", "assumptions": [], "chart_type": "table"}\n```'
    assert parse_generated_query(raw).sql == "SELECT 1"


def test_invalid_json_is_rejected():
    with pytest.raises(GenerationError, match="valid JSON"):
        parse_generated_query("not json at all")


def test_missing_sql_is_rejected():
    with pytest.raises(GenerationError, match="contract"):
        parse_generated_query('{"assumptions": []}')


def test_non_object_json_is_rejected():
    with pytest.raises(GenerationError, match="not an object"):
        parse_generated_query("[1, 2, 3]")


def test_unknown_chart_type_is_dropped():
    query = parse_generated_query('{"sql": "SELECT 1", "chart_type": "pie"}')
    assert query.chart_type is None


def test_empty_response_is_rejected():
    with pytest.raises(GenerationError, match="empty"):
        parse_generated_query("   ")
