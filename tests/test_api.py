"""API contract + integration tests.

Opt-in via ``IT_DATABASE_URL``. Loads a small dataset, builds the analytical
views, and exercises the HTTP surface with FastAPI's TestClient. A ``Runtime``
with test doubles (in-memory cache, stub generator) is injected so no Redis,
network or LLM is required.
"""

from __future__ import annotations

import os
from types import SimpleNamespace

import pytest
from fakes import MemoryCache
from fastapi.testclient import TestClient
from insights_api.config import get_api_settings
from insights_api.deps import get_generator, get_summarizer
from insights_api.main import Runtime, create_app
from insights_api.services.nl2sql.generation import GeneratedQuery
from insights_etl.analytics import create_materialized_views
from insights_etl.config import Settings, SourceKind
from insights_etl.extract.synthetic import SyntheticExtractor
from insights_etl.load.postgres import load_postgres
from insights_etl.transform import normalize
from sqlalchemy import create_engine

DB_URL = os.getenv("IT_DATABASE_URL")

pytestmark = pytest.mark.skipif(
    not DB_URL, reason="Set IT_DATABASE_URL to run API integration tests"
)


class StubClient:
    def __init__(self, sql: str) -> None:
        self.sql = sql

    def generate(self, question: str, schema: str, context: str) -> GeneratedQuery:
        return GeneratedQuery(sql=self.sql)

    def summarize(self, question, columns, rows) -> str:
        return f"Stub summary over {len(rows)} rows."


@pytest.fixture(scope="module")
def api():
    settings = Settings(
        database_url=DB_URL,
        etl_source=SourceKind.SYNTHETIC,
        synthetic_titles=3000,
        synthetic_seed=5,
    )
    load_postgres(normalize(SyntheticExtractor(settings).extract()), settings)

    engine = create_engine(DB_URL, future=True)
    create_materialized_views(engine)

    stub = StubClient("SELECT month, releases, total_revenue FROM mv_seasonal ORDER BY month")
    runtime = Runtime(
        settings=get_api_settings(),
        engine=engine,
        cache=MemoryCache(),
        generator=stub,
        summarizer=stub,
        retriever=None,
    )
    app = create_app(runtime=runtime)
    app.dependency_overrides[get_generator] = lambda: stub
    app.dependency_overrides[get_summarizer] = lambda: stub

    with TestClient(app) as client:
        yield SimpleNamespace(client=client, app=app, engine=engine)


def test_health(api):
    body = api.client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["database"] is True


def test_overview(api):
    body = api.client.get("/api/overview").json()
    assert body["total_titles"] == 3000
    assert body["total_genres"] == 19
    assert body["total_revenue"] > 0


def test_overview_respects_year_and_genre_filters(api):
    by_year = api.client.get(
        "/api/overview", params={"year_from": 2000, "year_to": 2001}
    ).json()
    assert 0 < by_year["total_titles"] < 3000
    assert by_year["latest_release_year"] <= 2001

    by_genre = api.client.get("/api/overview", params={"genre": "Horror"}).json()
    assert by_genre["total_titles"] < 3000
    assert by_genre["top_genre"] == "Horror"


def test_coverage_reports_data_years(api):
    body = api.client.get("/api/coverage").json()
    assert body["min_year"] >= 1800
    assert body["max_year"] >= 2000


def test_seasonal_has_twelve_months(api):
    body = api.client.get("/api/trends/seasonal").json()
    assert body["row_count"] == 12
    assert body["columns"] == [
        "month", "releases", "total_revenue", "avg_revenue", "titles_with_revenue", "avg_roi",
        "median_roi",
    ]


def test_top_titles_respects_limit(api):
    body = api.client.get("/api/top-items/titles", params={"limit": 5}).json()
    assert body["row_count"] == 5


def test_budget_cohorts(api):
    body = api.client.get("/api/overview/budget-cohorts").json()
    assert body["row_count"] == 4


def test_director_drilldown_requires_valid_name(api):
    # Unknown director -> empty but valid response.
    body = api.client.get("/api/drill-down/director", params={"name": "Nobody Person"}).json()
    assert body["row_count"] == 0
    # Missing required param -> validation error.
    assert api.client.get("/api/drill-down/director").status_code == 422


def test_invalid_query_param_rejected(api):
    assert api.client.get("/api/trends/seasonal", params={"month": 13}).status_code == 422


def test_ask_executes_valid_query(api):
    body = api.client.post("/api/ask", json={"question": "revenue seasonality"}).json()
    assert body["rejected"] is False
    assert body["row_count"] == 12
    assert body["confidence"] in {"medium", "high"}
    assert body["sql"]


def test_ask_rejects_malicious_sql(api):
    api.app.dependency_overrides[get_generator] = lambda: StubClient("DROP TABLE titles")
    api.app.dependency_overrides[get_summarizer] = lambda: StubClient("")
    try:
        body = api.client.post("/api/ask", json={"question": "drop the table"}).json()
        assert body["rejected"] is True
        assert "Only SELECT" in body["reason"]
        assert body["row_count"] == 0
    finally:
        stub = StubClient("SELECT month FROM mv_seasonal ORDER BY month")
        api.app.dependency_overrides[get_generator] = lambda: stub
        api.app.dependency_overrides[get_summarizer] = lambda: stub


def test_multigenre_and_year_range_filters(api):
    body = api.client.get(
        "/api/trends/genre-roi",
        params=[
            ("genre", "Drama"),
            ("genre", "Comedy"),
            ("year_from", 2000),
            ("year_to", 2010),
        ],
    ).json()
    genres = {row[0] for row in body["rows"]}
    years = {row[1] for row in body["rows"]}
    assert genres <= {"Drama", "Comedy"}
    assert years and all(2000 <= year <= 2010 for year in years)


def test_responses_are_cached(api):
    params = [("genre", "Drama")]
    first = api.client.get("/api/trends/market-share", params=params).json()
    second = api.client.get("/api/trends/market-share", params=params).json()
    assert first.get("cached") is False
    assert second["cached"] is True
