"""Integration test for the analytical materialized views.

Opt-in via ``IT_DATABASE_URL`` (same convention as the loader test). Loads a
small synthetic dataset, builds the views, and asserts shape + correctness:

    IT_DATABASE_URL=postgresql+psycopg2://insights:insights@localhost:5432/insights \
        pytest tests/test_analytics_integration.py
"""

from __future__ import annotations

import os

import pytest
from insights_etl.analytics import (
    VIEWS,
    create_materialized_views,
    query_view,
    refresh_materialized_views,
)
from insights_etl.config import Settings, SourceKind
from insights_etl.extract.synthetic import SyntheticExtractor
from insights_etl.load.postgres import load_postgres
from insights_etl.transform import normalize
from sqlalchemy import create_engine

DB_URL = os.getenv("IT_DATABASE_URL")

pytestmark = pytest.mark.skipif(
    not DB_URL, reason="Set IT_DATABASE_URL to run analytics integration tests"
)


@pytest.fixture(scope="module")
def engine():
    settings = Settings(
        database_url=DB_URL,
        etl_source=SourceKind.SYNTHETIC,
        synthetic_titles=5000,
        synthetic_seed=11,
    )
    data = normalize(SyntheticExtractor(settings).extract())
    load_postgres(data, settings)

    eng = create_engine(DB_URL, future=True)
    create_materialized_views(eng)
    return eng


@pytest.mark.parametrize("spec", VIEWS, ids=[s.name for s in VIEWS])
def test_view_is_populated_with_expected_columns(engine, spec):
    frame = query_view(engine, spec.name)
    assert list(frame.columns) == list(spec.columns)
    assert len(frame) > 0


def test_market_share_sums_to_about_100_per_year(engine):
    frame = query_view(engine, "mv_market_share")
    sample_year = int(frame["year"].iloc[0])
    total = frame.loc[frame["year"] == sample_year, "market_share_pct"].sum()
    assert 99.0 <= float(total) <= 101.0


def test_budget_cohorts_has_four_quartiles(engine):
    frame = query_view(engine, "mv_budget_cohorts")
    assert set(frame["budget_quartile"].tolist()) == {1, 2, 3, 4}


def test_studio_segments_both_present(engine):
    frame = query_view(engine, "mv_franchise_vs_standalone")
    assert {"multi_title_studio", "small_studio"} <= set(frame["segment"].tolist())


def test_limit_and_filter_are_applied(engine):
    top = query_view(engine, "mv_top_titles", limit=5)
    assert len(top) == 5

    genre = str(top["genre"].iloc[0])
    filtered = query_view(engine, "mv_top_titles", filters={"genre": genre}, limit=10)
    assert len(filtered) > 0
    assert set(filtered["genre"].tolist()) == {genre}


def test_multi_value_filter(engine):
    frame = query_view(engine, "mv_budget_cohorts", filters={"budget_quartile": [1, 4]})
    assert set(frame["budget_quartile"].tolist()) == {1, 4}


def test_refresh_is_safe(engine):
    refresh_materialized_views(engine)  # should not raise


def test_seasonal_releases_cover_every_dated_title(engine):
    frame = query_view(engine, "mv_seasonal")
    with engine.connect() as conn:
        expected = conn.exec_driver_sql(
            "SELECT count(*) FROM titles WHERE release_date IS NOT NULL"
        ).scalar()
    assert int(frame["releases"].sum()) == int(expected)


def test_budget_cohorts_partition_all_eligible_titles(engine):
    frame = query_view(engine, "mv_budget_cohorts")
    with engine.connect() as conn:
        expected = conn.exec_driver_sql(
            "SELECT count(*) FROM titles WHERE budget >= 1000"
        ).scalar()
    assert int(frame["titles"].sum()) == int(expected)
    assert set(frame["budget_quartile"].tolist()) == {1, 2, 3, 4}


def test_top_titles_are_not_truncated_per_genre(engine):
    frame = query_view(engine, "mv_top_titles")
    # Each genre keeps its full ranked list (a global LIMIT used to starve genres).
    for _, group in frame.groupby("genre"):
        assert list(group["rank_in_genre"].sort_values()) == list(range(1, len(group) + 1))


def test_director_trajectory_has_no_duplicate_films(engine):
    frame = query_view(engine, "mv_director_trajectory")
    assert not frame.duplicated(subset=["director", "title_id"]).any()


def test_genre_roi_median_matches_direct_sql(engine):
    frame = query_view(engine, "mv_genre_roi")
    row = frame.iloc[0]
    with engine.connect() as conn:
        direct = conn.exec_driver_sql(
            """
            SELECT percentile_cont(0.5) WITHIN GROUP (
                       ORDER BY t.revenue::numeric / NULLIF(t.budget, 0))
            FROM titles t
            JOIN title_genres tg ON tg.title_id = t.title_id
            JOIN genres g ON g.genre_id = tg.genre_id
            WHERE g.name = %s AND t.release_year = %s AND t.budget > 0 AND t.revenue > 0
            """,
            (str(row["genre"]), int(row["release_year"])),
        ).scalar()
    assert abs(float(row["median_roi"]) - round(float(direct), 3)) < 1e-6
