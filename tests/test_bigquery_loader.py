"""Tests for the BigQuery warehouse loader (offline)."""

from __future__ import annotations

import pytest
from insights_etl.config import Settings
from insights_etl.load.bigquery import load_bigquery


def test_load_bigquery_requires_configuration():
    settings = Settings(gcp_project=None, database_url="postgresql://unused")
    with pytest.raises(RuntimeError, match="GCP_PROJECT"):
        load_bigquery(None, settings)
