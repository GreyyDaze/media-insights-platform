"""Registry of analytical views and a safe, parameterized query runner.

The registry is the single source of truth: it names each materialized view,
points at its SQL file, and documents the endpoint / SQL technique it backs.
The API layer (later) and the tests both read from here, so they cannot drift.

``query_view`` never interpolates user values into SQL. Values are passed as
bound parameters; identifiers are restricted to a per-view whitelist.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

import pandas as pd
from sqlalchemy import Engine, text

log = logging.getLogger(__name__)

_ALLOWED_DIRECTIONS = {"asc", "desc"}


@dataclass(frozen=True)
class ViewSpec:
    """Metadata + query contract for one materialized view."""

    name: str
    file: str
    endpoint: str
    technique: str
    description: str
    columns: tuple[str, ...]
    filter_columns: tuple[str, ...] = ()
    order_by: str = ""


VIEWS: tuple[ViewSpec, ...] = (
    ViewSpec(
        name="mv_genre_roi",
        file="01_genre_roi.sql",
        endpoint="/api/trends/genre-roi",
        technique="percentile_cont (median) + CTE + RANK window",
        description="Median ROI (revenue/budget) per genre per release year.",
        columns=("genre", "release_year", "title_count", "median_roi", "mean_roi", "roi_rank"),
        filter_columns=("genre", "release_year"),
        order_by="release_year, roi_rank",
    ),
    ViewSpec(
        name="mv_revenue_growth",
        file="02_revenue_growth.sql",
        endpoint="/api/trends/revenue-growth",
        technique="LAG() window + named WINDOW clause",
        description="Month-over-month revenue growth per genre.",
        columns=("genre", "month", "revenue", "prev_revenue", "mom_growth_pct"),
        filter_columns=("genre",),
        order_by="genre, month",
    ),
    ViewSpec(
        name="mv_top_titles",
        file="03_top_titles.sql",
        endpoint="/api/top-items/titles",
        technique="Bayesian weighted rating + CTE + HAVING + ROW_NUMBER/RANK windows",
        description="Top rated titles above a vote threshold, ranked per genre and overall.",
        columns=(
            "genre", "title_id", "title", "release_year",
            "rating", "vote_count", "weighted_rating", "rank_in_genre", "global_rank",
        ),
        filter_columns=("genre", "release_year"),
        order_by="global_rank",
    ),
    ViewSpec(
        name="mv_market_share",
        file="04_market_share.sql",
        endpoint="/api/trends/market-share",
        technique="SUM() OVER (PARTITION BY year)",
        description="Each genre's share of the year's genre tags.",
        columns=("year", "genre", "releases", "total_releases", "market_share_pct"),
        filter_columns=("genre", "year"),
        order_by="year, market_share_pct desc",
    ),
    ViewSpec(
        name="mv_studio_segments",
        file="05_studio_segments.sql",
        endpoint="/api/overview/studio-segments",
        technique="CTE + self-join + conditional aggregation",
        description="Studio-size segments (multi-title company vs small) and performance.",
        columns=(
            "segment", "titles", "avg_rating", "total_revenue",
            "avg_revenue", "avg_roi", "median_roi",
        ),
        filter_columns=("segment",),
        order_by="segment",
    ),
    ViewSpec(
        name="mv_seasonal",
        file="06_seasonal.sql",
        endpoint="/api/trends/seasonal",
        technique="date extract + conditional aggregation (FILTER / CASE)",
        description="Release seasonality: volume, revenue and ROI by month.",
        columns=(
            "month", "releases", "total_revenue",
            "avg_revenue", "titles_with_revenue", "avg_roi", "median_roi",
        ),
        filter_columns=("month",),
        order_by="month",
    ),
    ViewSpec(
        name="mv_director_trajectory",
        file="07_director_trajectory.sql",
        endpoint="/api/drill-down/director",
        technique="ROW_NUMBER + running window average",
        description="Per-director film sequence with cumulative average rating.",
        columns=(
            "director", "film_index", "title_id",
            "release_year", "rating", "career_avg_rating",
        ),
        filter_columns=("director",),
        order_by="director, film_index",
    ),
    ViewSpec(
        name="mv_budget_cohorts",
        file="08_budget_cohorts.sql",
        endpoint="/api/overview/budget-cohorts",
        technique="NTILE(4) cohorting + grouped aggregation",
        description="Budget quartile cohorts and their efficiency metrics.",
        columns=(
            "budget_quartile", "titles", "min_budget",
            "max_budget", "avg_rating", "total_revenue", "avg_roi", "median_roi",
        ),
        filter_columns=("budget_quartile",),
        order_by="budget_quartile",
    ),
)

_BY_NAME = {spec.name: spec for spec in VIEWS}


def get_view(name: str) -> ViewSpec:
    """Look up a view spec by name."""
    try:
        return _BY_NAME[name]
    except KeyError as exc:
        raise KeyError(f"Unknown view: {name!r}. Known: {sorted(_BY_NAME)}") from exc


def _validate_order_by(order_by: str, allowed: tuple[str, ...]) -> str:
    """Allow only ``column [asc|desc]`` tokens whose columns are whitelisted."""
    parts: list[str] = []
    for token in filter(None, (t.strip() for t in order_by.split(","))):
        bits = token.split()
        column = bits[0]
        direction = bits[1].lower() if len(bits) > 1 else "asc"
        if column not in allowed:
            raise ValueError(f"Cannot order by unknown column: {column!r}")
        if direction not in _ALLOWED_DIRECTIONS:
            raise ValueError(f"Invalid sort direction: {direction!r}")
        parts.append(f'"{column}" {direction.upper()}')
    return ", ".join(parts)


def query_view(
    engine: Engine,
    name: str,
    filters: dict[str, object] | None = None,
    ranges: dict[str, tuple[object | None, object | None]] | None = None,
    limit: int | None = None,
    order_by: str | None = None,
) -> pd.DataFrame:
    """Run a read-only query against a registered view.

    Values in ``filters`` are bound as parameters; only whitelisted columns are
    accepted. Lists become ``= ANY(:p)`` predicates. ``ranges`` maps a column to
    an inclusive ``(low, high)`` tuple; either bound may be ``None``.
    """
    spec = get_view(name)
    clauses: list[str] = []
    params: dict[str, object] = {}

    for key, value in (filters or {}).items():
        if key not in spec.filter_columns:
            raise ValueError(
                f"{key!r} is not a filterable column for {spec.name}. "
                f"Allowed: {spec.filter_columns}"
            )
        param = f"p_{key}"
        if isinstance(value, (list, tuple, set)):
            clauses.append(f'"{key}" = ANY(:{param})')
        else:
            clauses.append(f'"{key}" = :{param}')
        params[param] = value

    for key, (low, high) in (ranges or {}).items():
        if key not in spec.filter_columns:
            raise ValueError(
                f"{key!r} is not a filterable column for {spec.name}. "
                f"Allowed: {spec.filter_columns}"
            )
        if low is not None:
            clauses.append(f'"{key}" >= :{key}_lo')
            params[f"{key}_lo"] = low
        if high is not None:
            clauses.append(f'"{key}" <= :{key}_hi')
            params[f"{key}_hi"] = high

    resolved_order = order_by if order_by is not None else spec.order_by
    order_sql = _validate_order_by(resolved_order, spec.columns) if resolved_order else ""

    sql = f'SELECT {", ".join(spec.columns)} FROM {spec.name}'
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)
    if order_sql:
        sql += f" ORDER BY {order_sql}"
    if limit is not None:
        sql += " LIMIT :_limit"
        params["_limit"] = int(limit)

    with engine.connect() as conn:
        return pd.read_sql(text(sql), conn, params=params)
