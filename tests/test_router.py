"""Tests for deterministic Ask schema routing (offline)."""

from __future__ import annotations

from insights_api.services.nl2sql.router import choose_schema
from insights_api.services.nl2sql.schema import BIGQUERY_SCHEMA, POSTGRES_SCHEMA


def test_disabled_bigquery_always_uses_postgres():
    assert choose_schema("top genres by revenue", bigquery_enabled=False) is POSTGRES_SCHEMA
    assert choose_schema("keyword trends for users", bigquery_enabled=False) is POSTGRES_SCHEMA


def test_simple_question_stays_on_postgres():
    schema = choose_schema("top 10 titles by revenue", bigquery_enabled=True)
    assert schema is POSTGRES_SCHEMA


def test_deep_question_routes_to_bigquery():
    schema = choose_schema("which keywords correlate with high ratings", bigquery_enabled=True)
    assert schema is BIGQUERY_SCHEMA


def test_full_history_question_routes_to_bigquery():
    schema = choose_schema("rating trends over the last decade", bigquery_enabled=True)
    assert schema is BIGQUERY_SCHEMA
