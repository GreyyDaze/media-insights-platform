"""Orchestrates the NL->SQL assistant:

    question
      -> semantic layer      (business terms -> technical definitions)
      -> retrieval (RAG)     (relevant schema/glossary/examples)
      -> generate            (strict JSON: sql + assumptions + chart_type)
      -> VALIDATE            (sqlglot guardrails)
      -> execute (read-only) (the database is the source of truth)
      -> grounded summary
      -> deterministic confidence

The LLM is a translator and presenter, never the oracle. The validator is the
trust boundary: if it rejects the SQL, nothing executes.
"""

from __future__ import annotations

import logging
import re
from collections.abc import Callable
from dataclasses import dataclass, field

from sqlalchemy import Engine

from ...config import ApiSettings
from ...db import execute_readonly
from .client import SqlGenerator, Summarizer
from .confidence import LOW, score_confidence
from .documents import render_context
from .generation import GeneratedQuery, GenerationError
from .retrieval import Retriever
from .schema import POSTGRES_SCHEMA, Schema
from .semantic import normalize_question
from .validator import validate_sql

log = logging.getLogger(__name__)

Executor = Callable[[str], tuple[list[str], list[list]]]


@dataclass
class AskResult:
    question: str
    sql: str | None
    columns: list[str] = field(default_factory=list)
    rows: list[list] = field(default_factory=list)
    summary: str = ""
    confidence: str = LOW
    assumptions: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    rejected: bool = False
    reason: str | None = None
    source: str = POSTGRES_SCHEMA.name

    @property
    def row_count(self) -> int:
        return len(self.rows)


# Assumptions are user-facing, so database/statistics jargon the model may
# still emit is rewritten in place (never dropped — the count feeds confidence).
_VIEW_RE = re.compile(
    r"(?i)\b(?:the\s+)?pre[-\s‐‑‒–—]?aggregated\s+(?:mv_\w+|[\w\s]{1,40}?)\s+views?\b"
)
_ANY_VIEW_RE = re.compile(r"(?i)\bmv_\w+\s+views?\b")
_DIV_ZERO_RE = re.compile(r"(?i)/\s*NULLIF\s*\(\s*\w+\s*,\s*0\s*\)")
_ZERO_BUDGET_RE = re.compile(r"(?i)budget or revenue of 0 means unknown \(null\)")
_MEDIAN_ROI_RE = re.compile(r"(?i)\bmedian\s+roi\b")
_MEDIAN_RE = re.compile(r"(?i)\bmedian\b")
_MEAN_RE = re.compile(r"(?i)\bmean\b")
_AGGREGATED_RE = re.compile(r"(?i)\baggregated\b")
_EXTRA_SPACE_RE = re.compile(r"\s{2,}")


def _plain(text: str) -> str:
    """Rewrite technical wording in an assumption into everyday language."""
    text = _VIEW_RE.sub("the pre-calculated data", text)
    text = _ANY_VIEW_RE.sub("the pre-calculated data", text)
    text = _DIV_ZERO_RE.sub("divided by the budget", text)
    text = _ZERO_BUDGET_RE.sub("titles without a known budget are left out", text)
    text = _MEDIAN_ROI_RE.sub("typical return", text)
    text = _MEDIAN_RE.sub("typical", text)
    text = _MEAN_RE.sub("average", text)
    # Keep sentence-initial capitalization ("Aggregated..." -> "Combined...").
    starts_sentence = bool(re.match(r"[A-Za-z]", text))
    text = _AGGREGATED_RE.sub("combined", text)
    if starts_sentence:
        text = text[0].upper() + text[1:]
    return _EXTRA_SPACE_RE.sub(" ", text).strip()


def _merge_assumptions(semantic: list[str], generated: list[str]) -> list[str]:
    seen: set[str] = set()
    merged: list[str] = []
    for item in [*semantic, *generated]:
        text = _plain(item.strip())
        if text and text not in seen:
            seen.add(text)
            merged.append(text)
    return merged


def _build_context(question: str, retriever: Retriever | None, k: int) -> tuple[str, list[str]]:
    """Return (prompt context, semantic assumptions) for the generator."""
    semantic = normalize_question(question)
    parts: list[str] = []
    if semantic.render():
        parts.append(semantic.render())
    if retriever is not None:
        try:
            docs = retriever.retrieve(question, k=k)
        except Exception as exc:  # retrieval is an enhancement, not a gate
            log.warning("Retrieval failed, continuing without it: %s", exc)
            docs = []
        rendered = render_context(docs)
        if rendered:
            parts.append(rendered)
    return "\n\n".join(parts), semantic.assumptions


def answer_question(
    question: str,
    *,
    settings: ApiSettings,
    generator: SqlGenerator,
    summarizer: Summarizer | None = None,
    executor: Executor | None = None,
    engine: Engine | None = None,
    retriever: Retriever | None = None,
    schema: Schema = POSTGRES_SCHEMA,
) -> AskResult:
    """Full pipeline for a single question. Never raises on bad SQL."""
    if executor is None:
        if engine is None:
            raise ValueError("Either `engine` or `executor` must be provided.")
        executor = lambda sql: execute_readonly(  # noqa: E731
            engine, sql, settings.sql_max_rows, settings.sql_statement_timeout_ms
        )

    context, semantic_assumptions = _build_context(
        question, retriever, settings.nl2sql_retrieval_k
    )

    # 1. Generate (strict structured output).
    try:
        generated: GeneratedQuery = generator.generate(question, schema.context(), context)
    except GenerationError as exc:
        log.info("Structured-output rejection: %s", exc)
        return AskResult(
            question=question,
            source=schema.name,
            sql=None,
            confidence=LOW,
            assumptions=semantic_assumptions,
            rejected=True,
            reason="The assistant returned output that did not match the required format.",
        )
    except Exception as exc:  # pragma: no cover - network dependent
        log.warning("SQL generation failed: %s", exc)
        return AskResult(
            question=question,
            source=schema.name,
            sql=None,
            confidence=LOW,
            assumptions=semantic_assumptions,
            rejected=True,
            reason="The assistant could not generate a query for that question.",
        )

    assumptions = _merge_assumptions(semantic_assumptions, list(generated.assumptions))

    # 2. Validate.
    validation = validate_sql(
        generated.sql,
        max_rows=settings.sql_max_rows,
        max_subquery_depth=settings.sql_max_subquery_depth,
        schema=schema,
    )
    if not validation.ok:
        log.info("Rejected generated SQL: %s", validation.reason)
        return AskResult(
            question=question,
            source=schema.name,
            sql=generated.sql,
            confidence=LOW,
            assumptions=assumptions,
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
            source=schema.name,
            sql=validation.sql,
            confidence=LOW,
            assumptions=assumptions,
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

    # 5. Deterministic confidence.
    confidence = score_confidence(
        columns=columns,
        tables=validation.tables,
        modified=validation.limit_injected or bool(validation.warnings),
        assumptions=assumptions,
        row_count=len(rows),
    )

    return AskResult(
        question=question,
        source=schema.name,
        sql=validation.sql,
        columns=columns,
        rows=rows,
        summary=summary,
        confidence=confidence,
        assumptions=assumptions,
        warnings=validation.warnings,
    )
