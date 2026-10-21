"""LLM client for the NL->SQL assistant.

:class:`OpenAIChatClient` calls an OpenAI-compatible chat endpoint and returns
a strictly-parsed :class:`GeneratedQuery`. It only ever *proposes* SQL; the
validator decides whether it may run. An API key is required.
"""

from __future__ import annotations

import json
import logging
from typing import Protocol

import httpx

from ...config import ApiSettings
from .generation import GeneratedQuery, parse_generated_query

log = logging.getLogger(__name__)

_SYSTEM_PROMPT = (
    "You are a careful analytics engineer. Given a Postgres warehouse schema, "
    "translate the user's question into ONE read-only SELECT statement.\n"
    "Return ONLY a JSON object with exactly these keys:\n"
    '  "sql": string (the SELECT statement),\n'
    '  "assumptions": array of strings (2-4 short notes on how you read the '
    "question, each a full plain-English sentence for a business reader). "
    "Example good note: 'Looked at the best return for each genre across all "
    "years.' Example bad note (never do this): 'Used the mv_genre_roi view "
    "and its median_roi column.' No SQL, table or view names (never write "
    "things like mv_*), column names, database jargon, or statistical words "
    "like median/mean — say 'typical' or 'on average' instead,\n"
    '  "chart_type": one of "line", "bar" or "table".\n'
    "No prose and no code fences. Never write to the database. Only use "
    "tables/columns from the schema. Prefer the pre-aggregated mv_* views when "
    "they answer the question directly. If a view or table has multiple rows "
    "per entity (for example one row per genre and year), you MUST aggregate "
    "with GROUP BY (and pick one value with MAX/MIN/AVG as fits) so that each "
    "entity appears exactly once and the first column has no repeated "
    "labels — a chart must never show the same bar label twice.\n\n"
    "SCHEMA:\n{schema}\n\n{context}"
)

_SUMMARY_PROMPT = (
    "Summarize the query result in at most two sentences for a business "
    "reader. Use plain, everyday language. Never use statistical or "
    "technical words such as SQL, table, query, column, aggregate, median or "
    "quartile — if you need one, say 'typical' (for median), 'overall' or "
    "'on average' instead. Talk about titles, genres, money and returns. ROI "
    "values are multiples of a title's budget — write them as '23×' (or "
    "'23 times the budget'), never as percentages. State only what the data "
    "shows; do not speculate or add outside knowledge. If there are no rows, "
    "say the query returned no rows."
)


class SqlGenerator(Protocol):
    def generate(self, question: str, schema: str, context: str) -> GeneratedQuery: ...


class Summarizer(Protocol):
    def summarize(self, question: str, columns: list[str], rows: list[list]) -> str: ...


class OpenAIChatClient:
    """Minimal OpenAI-compatible chat client over httpx."""

    def __init__(self, settings: ApiSettings) -> None:
        self._model = settings.openai_model
        self._url = settings.openai_base_url.rstrip("/") + "/chat/completions"
        self._headers = {
            "Authorization": f"Bearer {settings.openai_api_key}",
            "Content-Type": "application/json",
        }

    def _chat(self, system: str, user: str, *, json_mode: bool = False) -> str:
        payload: dict[str, object] = {
            "model": self._model,
            "temperature": 0,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}
        response = httpx.post(self._url, headers=self._headers, json=payload, timeout=30)
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"]

    def generate(self, question: str, schema: str, context: str) -> GeneratedQuery:
        system = _SYSTEM_PROMPT.format(schema=schema, context=context)
        raw = self._chat(system, question, json_mode=True)
        return parse_generated_query(raw)

    def summarize(self, question: str, columns: list[str], rows: list[list]) -> str:
        preview = rows[:10]
        user = (
            f"Question: {question}\n"
            f"Columns: {columns}\n"
            f"Rows ({len(rows)} total, first {len(preview)}): {json.dumps(preview, default=str)}"
        )
        return self._chat(_SUMMARY_PROMPT, user).strip()


def build_client(settings: ApiSettings) -> OpenAIChatClient:
    """Return an LLM client, raising if no API key is configured."""
    if not settings.openai_api_key:
        raise RuntimeError(
            "OPENAI_API_KEY is required for the NL->SQL assistant but is not set."
        )
    log.info("NL->SQL: using OpenAI-compatible model %s", settings.openai_model)
    return OpenAIChatClient(settings)
