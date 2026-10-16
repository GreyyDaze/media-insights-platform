"""Orchestrates the NL->SQL assistant:

    question -> generate SQL -> VALIDATE -> execute (read-only) -> summarize
             -> confidence score

The validator is the trust boundary. If it rejects the SQL, nothing is executed
and the caller gets a clear reason instead of a raw database error.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from dataclasses import dataclass, field

from sqlalchemy import Engine

from ...config import ApiSettings
from ...db import execute_readonly
from .client import SqlGenerator, Summarizer
from .schema import schema_context
from .validator import validate_sql

log = logging.getLogger(__name__)

Executor = Callable[[str], tuple[list[str], list[list]]]

_CONFIDENCE_HIGH = "high"
_CONFIDENCE_MEDIUM = "medium"
_CONFIDENCE_LOW = "low"


@dataclass
class AskResult:
    question: str
    sql: str | None
    columns: list[str] = field(default_factory=list)
    rows: list[list] = field(default_factory=list)
    summary: str = ""
    confidence: str = _CONFIDENCE_LOW
    warnings: list[str] = field(default_factory=list)
    rejected: bool = False
    reason: str | None = None

    @property
    def row_count(self) -> int:
        return len(self.rows)


def _score_confidence(
    *,
    columns: list[str],
    tables: set[str],
    warnings: list[str],
    row_count: int,
) -> str:
    if row_count == 0:
        return _CONFIDENCE_LOW
    complex_query = len(columns) > 5 or len(tables) > 1
    if warnings or complex_query:
        return _CONFIDENCE_MEDIUM
    return _CONFIDENCE_HIGH


def answer_question(
    question: str,
    *,
    settings: ApiSettings,
    engine: Engine | None = None,
    generator: SqlGenerator,
    summarizer: Summarizer | None = None,
    executor: Executor | None = None,
) -> AskResult:
    """Full pipeline for a single question. Never raises on bad SQL."""
    if executor is None:
        if engine is None:
            raise ValueError("Either `engine` or `executor` must be provided.")
        executor = lambda sql: execute_readonly(  # noqa: E731
            engine, sql, settings.sql_max_rows, settings.sql_statement_timeout_ms
        )

    # 1. Generate.
    try:
        candidate = generator.generate_sql(question, schema_context())
    except Exception as exc:  # pragma: no cover - network dependent
        log.warning("SQL generation failed: %s", exc)
        return AskResult(
            question=question,
            sql=None,
            confidence=_CONFIDENCE_LOW,
            rejected=True,
            reason="The assistant could not generate a query for that question.",
        )

    # 2. Validate.
    validation = validate_sql(
        candidate,
        max_rows=settings.sql_max_rows,
        max_subquery_depth=settings.sql_max_subquery_depth,
    )
    if not validation.ok:
        log.info("Rejected generated SQL: %s", validation.reason)
        return AskResult(
            question=question,
            sql=candidate,
            confidence=_CONFIDENCE_LOW,
            rejected=True,
            reason=validation.reason,
        )

    # 3. Execute (read-only).
    try:
        columns, rows = executor(validation.sql or "")
    except Exception as exc:
        log.warning("Execution failed: %s", exc)
        return AskResult(
            question=question,
            sql=validation.sql,
            confidence=_CONFIDENCE_LOW,
            warnings=validation.warnings,
            rejected=True,
            reason="The query could not be executed safely.",
        )

    # 4. Summarize (grounded).
    summary = ""
    summarizer = summarizer or generator
    if hasattr(summarizer, "summarize"):
        try:
            summary = summarizer.summarize(question, columns, rows)  # type: ignore[attr-defined]
        except Exception as exc:  # pragma: no cover - network dependent
            log.warning("Summarization failed: %s", exc)
    if not summary:
        summary = "The query returned no rows." if not rows else f"Returned {len(rows)} rows."

    confidence = _score_confidence(
        columns=columns,
        tables=validation.tables,
        warnings=validation.warnings,
        row_count=len(rows),
    )

    return AskResult(
        question=question,
        sql=validation.sql,
        columns=columns,
        rows=rows,
        summary=summary,
        confidence=confidence,
        warnings=validation.warnings,
    )
