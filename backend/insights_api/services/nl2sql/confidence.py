"""Deterministic confidence scoring.

The confidence shown to the user is **computed from the query's actual shape and
result**, not taken from the model. A model that sounds confident is not the
same as a query that is simple, fully resolved by the schema, and returned rows.
This keeps the badge honest and testable.
"""

from __future__ import annotations

HIGH = "high"
MEDIUM = "medium"
LOW = "low"

_MAX_SIMPLE_COLUMNS = 5


def score_confidence(
    *,
    columns: list[str],
    tables: set[str],
    modified: bool,
    assumptions: list[str],
    row_count: int,
) -> str:
    """Return ``high`` / ``medium`` / ``low`` from deterministic rules.

    * **low** — empty result, or two or more assumptions were required.
    * **medium** — joins, a wide projection, a single assumption, or the
      validator had to modify the query (limit injected/capped).
    * **high** — a simple, single-table, fully-resolved query that returned rows.
    """
    if row_count == 0:
        return LOW
    if len(assumptions) >= 2:
        return LOW

    joins = len(tables) > 1
    wide = len(columns) > _MAX_SIMPLE_COLUMNS
    if joins or wide or modified or len(assumptions) == 1:
        return MEDIUM
    return HIGH
