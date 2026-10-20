"""Analytics service: turns registered views and ad-hoc aggregates into plain
JSON-ready dicts. Keeps SQL/ORM concerns out of the routers.
"""

from __future__ import annotations

from typing import Any

from insights_etl.analytics import query_view
from sqlalchemy import Engine, text

from ..db import _jsonable

_OVERVIEW_SQL = """
SELECT
    (SELECT count(*) FROM titles)                                        AS total_titles,
    (SELECT count(*) FROM genres)                                        AS total_genres,
    (SELECT coalesce(sum(revenue), 0) FROM titles)                       AS total_revenue,
    (SELECT round(avg(rating)::numeric, 3) FROM titles
        WHERE rating IS NOT NULL)                                        AS avg_rating,
    -- Budgets below $1,000 are data-entry noise (revenue / 1 dollar) that
    -- would otherwise dominate the average.
    (SELECT round(avg(revenue::numeric / NULLIF(budget, 0)), 3) FROM titles
        WHERE budget >= 1000 AND revenue > 0)                            AS avg_roi,
    (SELECT g.name FROM title_genres tg
        JOIN genres g ON g.genre_id = tg.genre_id
        GROUP BY g.name ORDER BY count(*) DESC LIMIT 1)                  AS top_genre,
    (SELECT max(release_year) FROM titles)                               AS latest_release_year
"""


def _dataset(frame) -> dict[str, Any]:
    columns = [str(col) for col in frame.columns]
    rows = [[_jsonable(value) for value in row] for row in frame.itertuples(index=False)]
    return {"columns": columns, "rows": rows, "row_count": len(rows)}


def get_overview(engine: Engine) -> dict[str, Any]:
    with engine.connect() as conn:
        row = conn.execute(text(_OVERVIEW_SQL)).mappings().one()
    return {key: _jsonable(value) for key, value in row.items()}


def get_view(
    engine: Engine,
    name: str,
    filters: dict[str, Any] | None = None,
    ranges: dict[str, tuple[Any | None, Any | None]] | None = None,
    limit: int | None = None,
    order_by: str | None = None,
) -> dict[str, Any]:
    frame = query_view(
        engine, name, filters=filters, ranges=ranges, limit=limit, order_by=order_by
    )
    return _dataset(frame)
