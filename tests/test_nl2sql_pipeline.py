"""Tests for the NL->SQL orchestration pipeline (offline, fake collaborators)."""

from __future__ import annotations

from insights_api.config import ApiSettings
from insights_api.services.nl2sql.pipeline import answer_question


class FakeGenerator:
    def __init__(self, sql: str) -> None:
        self._sql = sql

    def generate_sql(self, question: str, schema: str) -> str:
        return self._sql

    def summarize(self, question, columns, rows) -> str:
        return f"Grounded summary for {len(rows)} rows."


class RaisingGenerator:
    def generate_sql(self, question: str, schema: str) -> str:
        raise RuntimeError("boom")


def _fake_executor(columns, rows, recorder=None):
    def executor(sql: str):
        if recorder is not None:
            recorder.append(sql)
        return columns, rows

    return executor


def _settings(**overrides) -> ApiSettings:
    return ApiSettings(**{"sql_max_rows": 1000, **overrides})


def test_valid_query_is_executed_and_scored_high():
    executed: list[str] = []
    gen = FakeGenerator(
        "SELECT genre, median_roi FROM mv_genre_roi ORDER BY median_roi DESC LIMIT 10"
    )
    result = answer_question(
        "best roi genres",
        settings=_settings(),
        generator=gen,
        executor=_fake_executor(["genre", "median_roi"], [["Comedy", 1.7]], executed),
    )
    assert result.rejected is False
    assert result.confidence == "high"
    assert result.row_count == 1
    assert "Grounded summary" in result.summary
    assert executed == [result.sql]


def test_malicious_sql_is_rejected_without_executing():
    executed: list[str] = []
    result = answer_question(
        "drop everything",
        settings=_settings(),
        generator=FakeGenerator("DROP TABLE titles"),
        executor=_fake_executor([], [], executed),
    )
    assert result.rejected is True
    assert result.confidence == "low"
    assert "Only SELECT" in (result.reason or "")
    assert executed == []  # critical: nothing ran


def test_empty_result_is_low_confidence():
    result = answer_question(
        "anything",
        settings=_settings(),
        generator=FakeGenerator("SELECT title FROM titles LIMIT 5"),
        executor=_fake_executor(["title"], []),
    )
    assert result.rejected is False
    assert result.confidence == "low"
    assert result.row_count == 0


def test_wide_or_multi_table_query_is_medium_confidence():
    columns = ["title_id", "title", "release_year", "budget", "revenue", "rating"]
    result = answer_question(
        "wide",
        settings=_settings(),
        generator=FakeGenerator(
            "SELECT title_id, title, release_year, budget, revenue, rating "
            "FROM titles LIMIT 3"
        ),
        executor=_fake_executor(columns, [[1, "X", 2020, 1, 2, 7.5]]),
    )
    assert result.confidence == "medium"


def test_generator_failure_is_handled_gracefully():
    result = answer_question(
        "anything",
        settings=_settings(),
        generator=RaisingGenerator(),
        executor=_fake_executor([], []),
    )
    assert result.rejected is True
    assert result.confidence == "low"
