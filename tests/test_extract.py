"""Tests for the extract layer and configuration."""

from __future__ import annotations

import pytest
from insights_etl.config import Settings, SourceKind
from insights_etl.extract import build_extractor
from insights_etl.extract.base import RawData
from insights_etl.extract.synthetic import SyntheticExtractor
from insights_etl.transform import normalize


def _settings(**overrides) -> Settings:
    base = {"synthetic_titles": 40, "synthetic_seed": 7, "etl_source": SourceKind.SYNTHETIC}
    base.update(overrides)
    return Settings(**base)


def test_synthetic_is_reproducible():
    a = SyntheticExtractor(_settings()).extract()
    b = SyntheticExtractor(_settings()).extract()
    assert a.movies.equals(b.movies)
    assert a.credits is not None and b.credits is not None
    assert a.credits.equals(b.credits)


def test_different_seed_changes_output():
    a = SyntheticExtractor(_settings(synthetic_seed=1)).extract()
    b = SyntheticExtractor(_settings(synthetic_seed=2)).extract()
    assert not a.movies["budget"].equals(b.movies["budget"])


def test_synthetic_has_raw_json_columns():
    raw = SyntheticExtractor(_settings()).extract()
    assert raw.source == "synthetic"
    assert raw.movies["genres"].str.startswith("[").all()
    assert raw.credits["cast"].str.startswith("[").all()


def test_synthetic_ratings_toggle():
    on = SyntheticExtractor(_settings(synthetic_ratings_daily=True)).extract()
    off = SyntheticExtractor(_settings(synthetic_ratings_daily=False)).extract()
    assert on.ratings_daily is not None and len(on.ratings_daily) > 0
    assert off.ratings_daily is None


def test_factory_auto_requires_a_real_source(tmp_path):
    settings = _settings(
        etl_source=SourceKind.AUTO,
        data_raw_dir=tmp_path,
        kaggle_username=None,
        kaggle_key=None,
    )
    with pytest.raises(RuntimeError):
        build_extractor(settings)


def test_synthetic_end_to_end_normalizes():
    raw: RawData = SyntheticExtractor(_settings(synthetic_titles=25)).extract()
    data = normalize(raw)
    assert data.report.titles == 25
    assert data.report.title_genres > 0
    assert data.report.credits > 0
    # every credit/rating must point to a real title
    title_ids = set(data.tables["titles"]["title_id"].tolist())
    assert set(data.tables["credits"]["title_id"].tolist()) <= title_ids
