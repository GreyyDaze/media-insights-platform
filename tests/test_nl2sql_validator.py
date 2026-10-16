"""Unit tests for the SQL guardrails (offline, no database)."""

from __future__ import annotations

import pytest
from insights_api.services.nl2sql.validator import validate_sql


def _validate(sql: str, max_rows: int = 1000, depth: int = 2):
    return validate_sql(sql, max_rows=max_rows, max_subquery_depth=depth)


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT genre, median_roi FROM mv_genre_roi ORDER BY median_roi DESC LIMIT 10",
        "SELECT title, rating FROM titles WHERE vote_count >= 100 ORDER BY rating DESC LIMIT 5",
        "WITH top AS (SELECT title_id FROM titles LIMIT 10) SELECT * FROM top",
        "SELECT g.name, count(*) FROM genres g GROUP BY g.name",
    ],
)
def test_valid_selects_are_accepted(sql):
    assert _validate(sql).ok is True


@pytest.mark.parametrize(
    ("sql", "fragment"),
    [
        ("DROP TABLE titles", "Only SELECT"),
        ("DELETE FROM titles", "Only SELECT"),
        ("UPDATE titles SET rating = 0", "Only SELECT"),
        ("INSERT INTO titles (title_id) VALUES (1)", "Only SELECT"),
        ("CREATE TABLE hack (id int)", "Only SELECT"),
        ("ALTER TABLE titles ADD COLUMN x int", "Only SELECT"),
        ("TRUNCATE titles", "Only SELECT"),
        ("SELECT 1; DROP TABLE titles", "one SQL statement"),
        ("SELECT * FROM users", "Unknown table"),
        ("SELECT secret FROM titles", "Unknown column"),
        ("SELECT t.nope FROM titles t", "Unknown column"),
        ("not sql at all", "Could not parse"),
        ("", "Empty SQL"),
    ],
)
def test_dangerous_sql_is_rejected(sql, fragment):
    result = _validate(sql)
    assert result.ok is False
    assert fragment.lower() in (result.reason or "").lower()


def test_limit_is_injected_when_missing():
    result = _validate("SELECT title FROM titles", max_rows=50)
    assert result.ok is True
    assert result.limit_injected is True
    assert "LIMIT 50" in (result.sql or "")
    assert any("injected" in warning.lower() for warning in result.warnings)


def test_oversized_limit_is_capped():
    result = _validate("SELECT title FROM titles LIMIT 999999", max_rows=100)
    assert result.ok is True
    assert result.limit_injected is True
    assert "LIMIT 100" in (result.sql or "")


def test_reasonable_limit_is_left_alone():
    result = _validate("SELECT title FROM titles LIMIT 10", max_rows=1000)
    assert result.limit_injected is False
    assert result.warnings == []


def test_deep_subqueries_are_rejected():
    sql = (
        "SELECT title FROM "
        "(SELECT title FROM (SELECT title FROM (SELECT title FROM titles) a) b) c"
    )
    result = _validate(sql, depth=2)
    assert result.ok is False
    assert "deep" in (result.reason or "").lower()


def test_cte_names_are_not_treated_as_tables():
    result = _validate("WITH x AS (SELECT title_id FROM titles) SELECT * FROM x")
    assert result.ok is True
