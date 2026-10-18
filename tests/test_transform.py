"""Unit tests for the transform layer (no database required)."""

from __future__ import annotations

import json

import pandas as pd
import pytest
from insights_etl.extract.base import RawData
from insights_etl.schemas import CREDITS, GENRES, RATINGS_DAILY, TABLES, TITLE_GENRES, TITLES
from insights_etl.transform.normalize import normalize, safe_parse


# ---------------------------------------------------------------------------
# safe_parse
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("value", "expected_items", "expected_ok"),
    [
        (None, [], True),
        ("", [], True),
        ("   ", [], True),
        ('[{"id": 1, "name": "Action"}]', [{"id": 1, "name": "Action"}], True),
        ("[{'id': 1, 'name': 'Action'}]", [{"id": 1, "name": "Action"}], True),
        ("not-json", [], False),
        ('{"a": 1}', [], False),  # valid JSON but not a list
        ([1, 2, 3], [1, 2, 3], True),
    ],
)
def test_safe_parse(value, expected_items, expected_ok):
    items, ok = safe_parse(value)
    assert items == expected_items
    assert ok is expected_ok


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------
def _raw_fixture() -> RawData:
    movies = pd.DataFrame(
        {
            "id": [1, 2, 2, 3, None],
            "title": ["Alpha", "Beta", "Beta dup", "Gamma", "NoId"],
            "original_language": ["en", "fr", "fr", "es", None],
            "release_date": ["2001-05-01", "2010-07-16", "2010-07-16", "invalid", "2020-01-01"],
            "budget": [1000, 2000, 2000, 3000, 4000],
            "revenue": [5000, 8000, 8000, 0, 100],
            "runtime": [90, 120, 120, 100, 100],
            "vote_average": [7.5, 6.0, 6.0, 8.1, 5.0],
            "vote_count": [100, 200, 200, 50, 10],
            "genres": [
                json.dumps([{"id": 28, "name": "Action"}, {"id": 35, "name": "Comedy"}]),
                json.dumps([{"id": 18, "name": "Drama"}]),
                json.dumps([{"id": 18, "name": "Drama"}]),
                "BROKEN",
                json.dumps([{"id": 27, "name": "Horror"}]),
            ],
            "production_companies": [
                json.dumps([{"id": 1, "name": "Alpha Studios"}]),
                "[]",
                "[]",
                json.dumps([{"id": 2, "name": "Gamma Films"}]),
                json.dumps([{"id": 3, "name": "Noid Co"}]),
            ],
        }
    )
    credits = pd.DataFrame(
        {
            "movie_id": [1, 2, 999],  # 999 does not exist -> must be dropped
            "cast": [
                json.dumps([{"name": "Actor One", "character": "Hero", "order": 0}]),
                json.dumps([{"name": "Actor Two", "character": "Villain", "order": 1}]),
                json.dumps([{"name": "Ghost", "character": "X", "order": 0}]),
            ],
            "crew": [
                json.dumps(
                    [{"name": "Director One", "job": "Director", "department": "Directing"}]
                ),
                json.dumps([{"name": "Writer One", "job": "Writer", "department": "Writing"}]),
                json.dumps(
                    [{"name": "Ghost", "job": "Director", "department": "Directing"}]
                ),
            ],
        }
    )
    ratings = pd.DataFrame(
        {
            "title_id": [1, 1, 999],
            "rating_date": ["2025-01-01", "2025-01-02", "2025-01-01"],
            "avg_rating": [7.4, 7.6, 9.9],
            "vote_count": [10, 12, 5],
        }
    )
    return RawData(source="fixture", movies=movies, credits=credits, ratings_daily=ratings)


@pytest.fixture()
def normalized():
    return normalize(_raw_fixture())


# ---------------------------------------------------------------------------
# Contract + correctness
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("table", list(TABLES))
def test_output_matches_contract_columns(normalized, table):
    assert list(normalized.tables[table].columns) == list(TABLES[table].columns)


def test_duplicate_and_missing_ids_are_removed(normalized):
    report = normalized.report
    assert report.raw_movies == 5
    assert report.dropped_missing_id == 1
    assert report.deduped_titles == 1
    assert report.titles == 3  # ids 1, 2, 3


def test_title_fields_are_normalized(normalized):
    titles = normalized.tables[TITLES].set_index("title_id")
    assert titles.loc[1, "release_year"] == 2001
    assert titles.loc[1, "production_company"] == "Alpha Studios"
    assert pd.isna(titles.loc[2, "production_company"])  # "[]" -> no company
    assert pd.isna(titles.loc[3, "release_date"])  # "invalid" -> NaT
    assert titles.loc[1, "type"] == "movie"


def test_genres_and_junction(normalized):
    genres = normalized.tables[GENRES].set_index("genre_id")["name"].to_dict()
    assert genres == {28: "Action", 35: "Comedy", 18: "Drama"}

    pairs = set(map(tuple, normalized.tables[TITLE_GENRES].to_numpy()))
    assert (1, 28) in pairs and (1, 35) in pairs and (2, 18) in pairs
    # title 3 has broken genres JSON -> no pairs
    assert not any(t == 3 for t, _ in pairs)


def test_bad_json_is_counted(normalized):
    assert normalized.report.dropped_bad_json == 1
    assert any("unparseable genres" in note for note in normalized.report.notes)


def test_referential_integrity_is_enforced(normalized):
    title_ids = set(normalized.tables[TITLES]["title_id"].tolist())
    credit_ids = set(normalized.tables[CREDITS]["title_id"].tolist())
    rating_ids = set(normalized.tables[RATINGS_DAILY]["title_id"].tolist())
    assert credit_ids <= title_ids
    assert rating_ids <= title_ids
    assert 999 not in credit_ids and 999 not in rating_ids


def test_credits_split_cast_and_crew(normalized):
    credits = normalized.tables[CREDITS]
    depts = set(credits["department"].dropna().tolist())
    assert {"Acting", "Directing", "Writing"} <= depts
    assert credits["credit_id"].is_unique


def test_ratings_dates_are_iso(normalized):
    dates = normalized.tables[RATINGS_DAILY]["rating_date"].tolist()
    assert dates and all(len(d) == 10 and d[4] == "-" for d in dates)
