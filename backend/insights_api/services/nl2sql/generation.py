"""The structured-output contract for SQL generation.

The model must return *strict JSON* — never prose — so the pipeline can validate
it before anything touches the database. A response that does not conform is
rejected outright (:class:`GenerationError`), which is the difference between a
trustworthy pipeline and "the model said so".

``model_confidence`` is advisory only; the real confidence is computed
deterministically in :mod:`.confidence` from the query's actual shape and result.
"""

from __future__ import annotations

import json
import logging

from pydantic import BaseModel, Field, ValidationError

log = logging.getLogger(__name__)

CHART_TYPES = ("line", "bar", "table")


class GeneratedQuery(BaseModel):
    """The JSON object the model is required to emit."""

    sql: str = Field(min_length=1)
    assumptions: list[str] = Field(default_factory=list)
    chart_type: str | None = None
    model_confidence: str | None = None


class GenerationError(RuntimeError):
    """Raised when the model output cannot be parsed into a GeneratedQuery."""


def _strip_fences(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        # Drop the opening fence line (``` or ```json) and the closing fence.
        first_newline = text.find("\n")
        if first_newline != -1:
            text = text[first_newline + 1 :]
        if text.rstrip().endswith("```"):
            text = text.rstrip()[:-3]
    return text.strip()


def parse_generated_query(raw: str) -> GeneratedQuery:
    """Parse a model response into :class:`GeneratedQuery` or raise."""
    if not raw or not raw.strip():
        raise GenerationError("Model returned an empty response.")

    payload = _strip_fences(raw)
    try:
        data = json.loads(payload)
    except json.JSONDecodeError as exc:
        raise GenerationError(f"Model did not return valid JSON: {exc}") from exc

    if not isinstance(data, dict):
        raise GenerationError("Model JSON was not an object.")

    try:
        query = GeneratedQuery.model_validate(data)
    except ValidationError as exc:
        raise GenerationError(f"Model JSON did not match the contract: {exc}") from exc

    if query.chart_type is not None and query.chart_type not in CHART_TYPES:
        # Unknown chart type is not fatal; let the frontend infer from the shape.
        query.chart_type = None
    return query
