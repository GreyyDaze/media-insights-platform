"""Integration test for the PostgreSQL loader.

Opt-in: only runs when ``IT_DATABASE_URL`` is set, so plain ``pytest`` stays
fast and dependency-free. Example:

    IT_DATABASE_URL=postgresql+psycopg2://insights:insights@localhost:5432/insights \
        pytest tests/test_postgres_integration.py
"""

from __future__ import annotations

import os

import pytest
from insights_etl.config import Settings, SourceKind
from insights_etl.extract.synthetic import SyntheticExtractor
from insights_etl.load.postgres import load_postgres
from insights_etl.transform import normalize
from sqlalchemy import create_engine, text

DB_URL = os.getenv("IT_DATABASE_URL")

pytestmark = pytest.mark.skipif(
    not DB_URL, reason="Set IT_DATABASE_URL to run Postgres integration tests"
)


def test_load_creates_schema_and_enforces_integrity():
    settings = Settings(
        database_url=DB_URL,
        etl_source=SourceKind.SYNTHETIC,
        synthetic_titles=200,
        synthetic_seed=3,
    )
    data = normalize(SyntheticExtractor(settings).extract())
    counts = load_postgres(data, settings)

    assert counts["titles"] == 200
    assert counts["credits"] == len(data.tables["credits"])

    engine = create_engine(DB_URL)
    with engine.connect() as conn:
        assert conn.execute(text("SELECT count(*) FROM titles")).scalar_one() == 200
        orphans = conn.execute(
            text(
                "SELECT count(*) FROM credits c "
                "LEFT JOIN titles t ON t.title_id = c.title_id "
                "WHERE t.title_id IS NULL"
            )
        ).scalar_one()
        assert orphans == 0
