"""Offline tests for the incremental TMDB sync (no network, no database).

The HTTP layer is driven by ``httpx.MockTransport`` so the client, extractor and
window logic are exercised without touching the real API.
"""

from __future__ import annotations

from datetime import date, timedelta

import httpx
import pandas as pd
import pytest
from insights_etl.backfill import collect_ids
from insights_etl.extract.tmdb import TmdbClient, TmdbSyncExtractor
from insights_etl.sync import _windows
from insights_etl.transform import normalize

_MOVIES = {
    11: {
        "id": 11,
        "title": "Star Wars",
        "original_title": "Star Wars",
        "original_language": "en",
        "release_date": "1977-05-25",
        "budget": 11_000_000,
        "revenue": 0,  # TMDB "unknown" -> must become NULL
        "runtime": 121,
        "vote_average": 8.2,
        "vote_count": 1200,
        "genres": [{"id": 12, "name": "Adventure"}, {"id": 28, "name": "Action"}],
        "production_companies": [{"id": 1, "name": "Lucasfilm"}],
    },
    22: {
        "id": 22,
        "title": "Ghostbusters",
        "original_title": "Ghostbusters",
        "original_language": "en",
        "release_date": "",
        "budget": 0,
        "revenue": 0,
        "runtime": 105,
        "vote_average": 7.2,
        "vote_count": 900,
        "genres": [{"id": 35, "name": "Comedy"}],
        "production_companies": [],
    },
}
_CREDITS = {
    11: {
        "cast": [{"name": "Mark Hamill", "character": "Luke", "order": 0}],
        "crew": [{"name": "George Lucas", "job": "Director", "department": "Directing"}],
    },
    22: {"cast": [{"name": "Bill Murray", "character": "Venkman", "order": 0}], "crew": []},
}


def _handler(request: httpx.Request) -> httpx.Response:
    path = request.url.path
    if path == "/3/movie/changes":
        page = int(request.url.params.get("page", 1))
        if page == 1:
            return httpx.Response(200, json={"page": 1, "total_pages": 2,
                                            "results": [{"id": 11}, {"id": 11}]})
        return httpx.Response(200, json={"page": 2, "total_pages": 2, "results": [{"id": 22}]})
    if path == "/3/discover/movie":
        page = int(request.url.params.get("page", 1))
        if page == 1:
            return httpx.Response(200, json={"page": 1, "total_pages": 2,
                                            "results": [{"id": 11}, {"id": 22}]})
        return httpx.Response(200, json={"page": 2, "total_pages": 2, "results": [{"id": 22}]})
    if path.startswith("/3/movie/") and path.endswith("/credits"):
        movie_id = int(path.split("/")[3])
        return httpx.Response(200, json=_CREDITS[movie_id])
    if path.startswith("/3/movie/"):
        movie_id = int(path.split("/")[3])
        if movie_id not in _MOVIES:
            return httpx.Response(404, json={"status_message": "Not found"})
        return httpx.Response(200, json=_MOVIES[movie_id])
    return httpx.Response(404, json={})


@pytest.fixture()
def client() -> TmdbClient:
    transport = httpx.MockTransport(_handler)
    return TmdbClient("test-key", client=httpx.Client(transport=transport, base_url=""))


def test_changed_movie_ids_paginates_and_dedupes(client):
    ids = client.changed_movie_ids(date(2025, 1, 1), date(2025, 1, 3))
    assert ids == [11, 22]


def test_movie_missing_returns_empty(client):
    assert client.movie(999) == {}


def test_discover_movie_ids_paginates_and_dedupes(client):
    ids = client.discover_movie_ids(date(2019, 1, 1), date(2019, 12, 31), min_vote_count=50)
    assert ids == [11, 22]


def test_collect_ids_dedupes_across_years(client):
    ids = collect_ids(client, 2018, 2019, min_vote_count=50)
    assert ids == [11, 22]


def test_extractor_maps_zero_budget_and_revenue_to_null(client):
    raw = TmdbSyncExtractor(client).extract([11, 22])
    movies = raw.movies.set_index("id")
    assert movies.loc[11, "budget"] == 11_000_000
    assert pd.isna(movies.loc[11, "revenue"])  # TMDB 0 -> unknown
    assert pd.isna(movies.loc[22, "budget"])
    assert pd.isna(movies.loc[22, "release_date"])
    assert raw.credits is not None and set(raw.credits["movie_id"]) == {11, 22}


def test_extracted_frames_normalize_cleanly(client):
    raw = TmdbSyncExtractor(client).extract([11, 22])
    data = normalize(raw, credit_id_start=500)
    titles = data.tables["titles"].set_index("title_id")
    assert set(titles.index) == {11, 22}
    assert titles.loc[11, "release_year"] == 1977
    assert titles.loc[11, "production_company"] == "Lucasfilm"
    # revenue 0 -> unknown survives all the way into the warehouse table
    assert pd.isna(titles.loc[11, "revenue"])
    # credit ids are allocated from the requested base, so sync never collides
    assert data.tables["credits"]["credit_id"].min() == 500


def test_movie_ids_missing_id_are_skipped():
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/credits"):
            return httpx.Response(200, json={"cast": [], "crew": []})
        return httpx.Response(200, json={"title": "No id here"})

    client = TmdbClient("k", client=httpx.Client(transport=httpx.MockTransport(handler)))
    raw = TmdbSyncExtractor(client).extract([7])
    assert raw.movies.empty


def test_retries_then_succeeds(monkeypatch):
    monkeypatch.setattr("insights_etl.extract.tmdb.time.sleep", lambda *_: None)
    calls = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        if calls["n"] < 3:
            return httpx.Response(503, json={})
        return httpx.Response(200, json={"id": 11, "title": "Star Wars"})

    client = TmdbClient(
        "k", max_retries=3, client=httpx.Client(transport=httpx.MockTransport(handler))
    )
    assert client.movie(11)["id"] == 11
    assert calls["n"] == 3


def test_windows_never_exceed_fourteen_days():
    windows = list(_windows(date(2025, 1, 1), date(2025, 2, 15)))
    assert windows[0] == (date(2025, 1, 1), date(2025, 1, 14))
    assert windows[-1][1] == date(2025, 2, 15)
    for start, stop in windows:
        assert (stop - start).days <= 13
    # contiguous, no gaps
    for (_, prev_stop), (next_start, _) in zip(windows, windows[1:], strict=False):
        assert next_start == prev_stop + timedelta(days=1)
