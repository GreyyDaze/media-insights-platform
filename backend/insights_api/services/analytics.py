"""Analytics service: turns registered views and ad-hoc aggregates into plain
JSON-ready dicts. Keeps SQL/ORM concerns out of the routers.
"""

from __future__ import annotations

from typing import Any

from insights_etl.analytics import query_view
from sqlalchemy import Engine, text

from ..db import _jsonable

_OVERVIEW_SQL = """
WITH filtered AS (
    SELECT t.*
    FROM titles t
    WHERE {where}
)
SELECT
    (SELECT count(*) FROM filtered)                                      AS total_titles,
    (SELECT count(*) FROM filtered WHERE revenue > 0)                     AS titles_with_revenue,
    (SELECT count(DISTINCT g.name) FROM title_genres tg
        JOIN genres g ON g.genre_id = tg.genre_id
        WHERE tg.title_id IN (SELECT title_id FROM filtered)
        {genre_clause})                                                   AS total_genres,
    (SELECT coalesce(sum(revenue), 0) FROM filtered)                     AS total_revenue,
    (SELECT round(avg(rating)::numeric, 3) FROM filtered
        WHERE rating IS NOT NULL)                                        AS avg_rating,
    -- Budgets below $1,000 are data-entry noise (revenue / 1 dollar) that
    -- would otherwise dominate the average.
    (SELECT round(avg(revenue::numeric / NULLIF(budget, 0)), 3) FROM filtered
        WHERE budget >= 1000 AND revenue > 0)                            AS avg_roi,
    (SELECT count(*) FROM filtered
        WHERE budget >= 1000 AND revenue > 0)                            AS roi_sample,
    (SELECT g.name FROM title_genres tg
        JOIN genres g ON g.genre_id = tg.genre_id
        JOIN filtered f ON f.title_id = tg.title_id
        WHERE TRUE {genre_clause}
        GROUP BY g.name ORDER BY count(*) DESC LIMIT 1)                  AS top_genre,
    (SELECT max(release_year) FROM filtered)                             AS latest_release_year
"""


def _dataset(frame) -> dict[str, Any]:
    columns = [str(col) for col in frame.columns]
    rows = [[_jsonable(value) for value in row] for row in frame.itertuples(index=False)]
    return {"columns": columns, "rows": rows, "row_count": len(rows)}


def get_overview(
    engine: Engine,
    *,
    year_from: int | None = None,
    year_to: int | None = None,
    genres: list[str] | None = None,
) -> dict[str, Any]:
    clauses: list[str] = []
    params: dict[str, Any] = {}
    if year_from is not None:
        clauses.append("t.release_year >= :year_from")
        params["year_from"] = year_from
    if year_to is not None:
        clauses.append("t.release_year <= :year_to")
        params["year_to"] = year_to
    if genres:
        clauses.append(
            "EXISTS (SELECT 1 FROM title_genres tg "
            "JOIN genres g ON g.genre_id = tg.genre_id "
            "WHERE tg.title_id = t.title_id AND g.name = ANY(:genres))"
        )
        params["genres"] = genres
    where = " AND ".join(clauses) if clauses else "TRUE"
    # Genre totals and the leading genre only consider selected genres, so a
    # Drama-tagged title that matches on Comedy does not vote for Drama.
    genre_clause = "AND g.name = ANY(:genres)" if genres else ""
    sql = _OVERVIEW_SQL.format(where=where, genre_clause=genre_clause)
    with engine.connect() as conn:
        row = conn.execute(text(sql), params).mappings().one()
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


def get_coverage(engine: Engine) -> dict[str, Any]:
    """Earliest and latest release years actually present in the warehouse."""
    with engine.connect() as conn:
        row = (
            conn.execute(
                text(
                    "SELECT min(release_year) AS min_year, max(release_year) AS max_year "
                    "FROM titles WHERE release_year > 0"
                )
            )
            .mappings()
            .one()
        )
    return {key: _jsonable(value) for key, value in row.items()}
