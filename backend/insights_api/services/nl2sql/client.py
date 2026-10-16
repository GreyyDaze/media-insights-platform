"""LLM clients for the NL->SQL assistant.

Two interchangeable implementations of the same two small interfaces:

* :class:`OpenAIChatClient` - calls an OpenAI-compatible chat endpoint.
* :class:`HeuristicClient`   - deterministic offline fallback used when no API
  key is configured (and by the test suite).

Both only ever *propose* SQL; the validator decides whether it may run.
"""

from __future__ import annotations

import json
import logging
from typing import Protocol

import httpx

from ...config import ApiSettings

log = logging.getLogger(__name__)

_SYSTEM_PROMPT = (
    "You are a careful analytics engineer. Given a Postgres warehouse schema, "
    "translate the user's question into ONE read-only SELECT statement.\n"
    "Rules: output only SQL, no prose and no code fences. Never write to the "
    "database. Only use tables/columns from the schema. Prefer the pre-aggregated "
    "mv_* views when they answer the question directly.\n\n"
    "SCHEMA:\n{schema}"
)

_SUMMARY_PROMPT = (
    "Summarize the query result in at most two sentences. State only what the "
    "data shows; do not speculate or add outside knowledge. If there are no "
    "rows, say the query returned no rows."
)


class SqlGenerator(Protocol):
    def generate_sql(self, question: str, schema: str) -> str: ...


class Summarizer(Protocol):
    def summarize(self, question: str, columns: list[str], rows: list[list]) -> str: ...


def _strip_fences(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text
        text = text.rsplit("```", 1)[0]
    return text.strip().rstrip(";")


class OpenAIChatClient:
    """Minimal OpenAI-compatible chat client over httpx."""

    def __init__(self, settings: ApiSettings) -> None:
        self._model = settings.openai_model
        self._url = settings.openai_base_url.rstrip("/") + "/chat/completions"
        self._headers = {
            "Authorization": f"Bearer {settings.openai_api_key}",
            "Content-Type": "application/json",
        }

    def _chat(self, system: str, user: str) -> str:
        payload = {
            "model": self._model,
            "temperature": 0,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
        }
        response = httpx.post(self._url, headers=self._headers, json=payload, timeout=30)
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"]

    def generate_sql(self, question: str, schema: str) -> str:
        return _strip_fences(self._chat(_SYSTEM_PROMPT.format(schema=schema), question))

    def summarize(self, question: str, columns: list[str], rows: list[list]) -> str:
        preview = rows[:10]
        user = (
            f"Question: {question}\n"
            f"Columns: {columns}\n"
            f"Rows ({len(rows)} total, first {len(preview)}): {json.dumps(preview, default=str)}"
        )
        return self._chat(_SUMMARY_PROMPT, user).strip()


class HeuristicClient:
    """Offline, rule-based fallback so the feature works without an LLM key."""

    _RULES: tuple[tuple[tuple[str, ...], str], ...] = (
        (("franchise", "standalone"),
         "SELECT segment, titles, avg_rating, avg_roi "
         "FROM mv_franchise_vs_standalone ORDER BY segment"),
        (("budget", "cohort"),
         "SELECT budget_quartile, titles, avg_roi "
         "FROM mv_budget_cohorts ORDER BY budget_quartile"),
        (("season",),
         "SELECT month, releases, total_revenue, avg_roi "
         "FROM mv_seasonal ORDER BY avg_roi DESC"),
        (("market share", "share"),
         "SELECT year, genre, market_share_pct "
         "FROM mv_market_share ORDER BY year, market_share_pct DESC"),
        (("growth", "month over month", "momentum"),
         "SELECT genre, month, mom_growth_pct "
         "FROM mv_revenue_growth ORDER BY mom_growth_pct DESC"),
        (("director",),
         "SELECT director, film_index, title_id, career_avg_rating "
         "FROM mv_director_trajectory ORDER BY career_avg_rating DESC"),
        (("roi",),
         "SELECT genre, release_year, median_roi, roi_rank "
         "FROM mv_genre_roi ORDER BY median_roi DESC LIMIT 10"),
        (("top", "rating", "rated"),
         "SELECT title, release_year, rating, vote_count "
         "FROM titles ORDER BY rating DESC, vote_count DESC LIMIT 10"),
    )

    def generate_sql(self, question: str, schema: str) -> str:
        lowered = question.lower()
        for keywords, sql in self._RULES:
            if any(keyword in lowered for keyword in keywords):
                return sql
        return (
            "SELECT title, release_year, rating, vote_count "
            "FROM titles ORDER BY vote_count DESC LIMIT 10"
        )

    def summarize(self, question: str, columns: list[str], rows: list[list]) -> str:
        if not rows:
            return "The query returned no rows."
        head = ", ".join(f"{col}={rows[0][i]}" for i, col in enumerate(columns))
        return f"Returned {len(rows)} rows. Top result: {head}."


def build_client(settings: ApiSettings) -> SqlGenerator:
    """Return an LLM client, or the heuristic fallback when unconfigured."""
    if settings.llm_enabled:
        log.info("NL->SQL: using OpenAI-compatible model %s", settings.openai_model)
        return OpenAIChatClient(settings)
    log.info("NL->SQL: no API key; using offline heuristic generator.")
    return HeuristicClient()
