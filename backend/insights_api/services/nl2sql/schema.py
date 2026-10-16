"""Schema context for the NL->SQL assistant.

Builds (a) the human/LLM-readable schema description injected into the prompt
and (b) the machine allow-list used by the validator. Both derive from the same
sources of truth (the ETL table contracts and the analytics view registry), so
the prompt and the guardrails cannot disagree.
"""

from __future__ import annotations

from insights_etl.analytics import VIEWS
from insights_etl.schemas import TABLES, TITLES

# Base tables (physical) + analytical views (preferred) + the convenience view.
ALLOWED_TABLES: dict[str, tuple[str, ...]] = {
    name: spec.columns for name, spec in TABLES.items()
}
for _view in VIEWS:
    ALLOWED_TABLES[_view.name] = _view.columns
ALLOWED_TABLES["v_titles"] = (*TABLES[TITLES].columns, "genres")

_ALLOWED_COLUMNS: set[str] = {col for cols in ALLOWED_TABLES.values() for col in cols}

_NOTES = (
    "Read-only SELECT statements only. No INSERT/UPDATE/DELETE/DROP/DDL. "
    "budget/revenue of 0 means 'unknown'. ROI = revenue / budget. "
    "Prefer the pre-aggregated mv_* views when they already answer the question."
)


def allowed_columns() -> set[str]:
    """Every column name that may appear in a generated query."""
    return set(_ALLOWED_COLUMNS)


def schema_context() -> str:
    """Render the schema block embedded in the system prompt."""
    lines = ["Tables and views (name: columns):"]
    for name in sorted(ALLOWED_TABLES):
        lines.append(f"  {name}({', '.join(ALLOWED_TABLES[name])})")
    lines.append("")
    lines.append("Notes: " + _NOTES)
    return "\n".join(lines)
