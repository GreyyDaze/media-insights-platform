"""Tests for the NL->SQL orchestration pipeline (offline, fake collaborators)."""

from __future__ import annotations

from insights_api.config import ApiSettings
from insights_api.services.nl2sql.generation import GeneratedQuery, GenerationError
from insights_api.services.nl2sql.pipeline import answer_question
from insights_api.services.nl2sql.schema import BIGQUERY_SCHEMA


class FakeGenerator:
    def __init__(self, sql: str, assumptions: list[str] | None = None, error=None) -> None:
        self._sql = sql
        self._assumptions = assumptions or []
        self._error = error

    def generate(self, question: str, schema: str, context: str) -> GeneratedQuery:
        if self._error is not None:
            raise self._error
        return GeneratedQuery(sql=self._sql, assumptions=self._assumptions)

    def summarize(self, question, columns, rows) -> str:
        return f"Grounded summary for {len(rows)} rows."


class RaisingGenerator:
    def generate(self, question: str, schema: str, context: str) -> GeneratedQuery:
        raise RuntimeError("boom")


class FakeRetriever:
    def __init__(self) -> None:
        self.queries: list[str] = []

    def retrieve(self, query: str, k: int = 6):
        self.queries.append(query)
        return []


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
        "show me the data",  # no business terms -> no assumptions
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


def test_semantic_assumptions_are_surfaced_and_lower_confidence():
    result = answer_question(
        "best roi low budget films",
        settings=_settings(),
        generator=FakeGenerator(
            "SELECT title, budget, revenue FROM titles "
            "WHERE budget > 0 AND budget < 10000000 LIMIT 5"
        ),
        executor=_fake_executor(["title", "budget", "revenue"], [["X", 1, 9]]),
    )
    assert len(result.assumptions) >= 2
    assert result.confidence == "low"


def test_generation_error_is_rejected_with_format_reason():
    result = answer_question(
        "anything",
        settings=_settings(),
        generator=FakeGenerator("", error=GenerationError("bad json")),
        executor=_fake_executor([], []),
    )
    assert result.rejected is True
    assert "format" in (result.reason or "").lower()


def test_generator_failure_is_handled_gracefully():
    result = answer_question(
        "anything",
        settings=_settings(),
        generator=RaisingGenerator(),
        executor=_fake_executor([], []),
    )
    assert result.rejected is True
    assert result.confidence == "low"


def test_bigquery_schema_path_uses_executor_and_tags_source():
    executed: list[str] = []
    result = answer_question(
        "which users rate the most",
        settings=_settings(),
        generator=FakeGenerator(
            "SELECT userid, count(*) FROM raw_ratings GROUP BY userid ORDER BY 2 DESC LIMIT 5"
        ),
        executor=_fake_executor(["userid", "c"], [["u1", 42]], executed),
        schema=BIGQUERY_SCHEMA,
    )
    assert result.rejected is False
    assert result.source == "bigquery"
    assert executed == [result.sql]


def test_retriever_is_queried_with_the_question():
    retriever = FakeRetriever()
    answer_question(
        "show me the data",
        settings=_settings(),
        generator=FakeGenerator("SELECT title FROM titles LIMIT 1"),
        executor=_fake_executor(["title"], [["X"]]),
        retriever=retriever,
    )
    assert retriever.queries == ["show me the data"]
