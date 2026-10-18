"""Tests for the raw-ratings -> ratings_daily aggregation (offline)."""

from __future__ import annotations

import pandas as pd
import pytest
from insights_etl.extract.ratings import aggregate_user_ratings, load_movie_id_map


def _write(tmp_path, rows: list[tuple[int, int, float, int]]):
    path = tmp_path / "ratings.csv"
    pd.DataFrame(rows, columns=["userId", "movieId", "rating", "timestamp"]).to_csv(
        path, index=False
    )
    return path


def test_daily_average_is_weighted_correctly(tmp_path):
    # Two users rate movie 1 on the same day: mean of (4, 6) = 5.0, count 2.
    path = _write(
        tmp_path,
        [
            (1, 1, 4.0, 1_600_000_000),
            (2, 1, 6.0, 1_600_010_000),
            (3, 2, 8.0, 1_700_000_000),
        ],
    )
    daily = aggregate_user_ratings(path).set_index(["title_id", "rating_date"])
    day = str(pd.to_datetime(1_600_000_000, unit="s").date())
    assert daily.loc[(1, day), "avg_rating"] == 5.0
    assert daily.loc[(1, day), "vote_count"] == 2


def test_correct_across_chunk_boundary(tmp_path):
    # Force multiple chunks so the sum/count combine path is exercised.
    rows = [(i, 1, float(i % 5 + 1), 1_600_000_000 + i) for i in range(10)]
    path = _write(tmp_path, rows)
    daily = aggregate_user_ratings(path, chunk_size=3)
    assert daily["vote_count"].sum() == 10
    assert daily["title_id"].nunique() == 1


def test_missing_columns_raise(tmp_path):
    path = tmp_path / "ratings.csv"
    pd.DataFrame({"a": [1], "b": [2]}).to_csv(path, index=False)
    with pytest.raises(ValueError, match="expected columns"):
        aggregate_user_ratings(path)


def test_missing_file_raises(tmp_path):
    with pytest.raises(FileNotFoundError):
        aggregate_user_ratings(tmp_path / "nope.csv")


def _write_links(tmp_path, rows: list[tuple[int, str, int]]):
    path = tmp_path / "links.csv"
    pd.DataFrame(rows, columns=["movieId", "imdbId", "tmdbId"]).to_csv(path, index=False)
    return path


def test_id_map_translates_movielens_to_tmdb(tmp_path):
    # movieId 10 is a MovieLens id; links maps it to TMDB id 500.
    ratings = _write(tmp_path, [(1, 10, 5.0, 1_600_000_000)])
    id_map = load_movie_id_map(_write_links(tmp_path, [(10, "tt1", 500)]))
    daily = aggregate_user_ratings(ratings, id_map=id_map)
    assert daily["title_id"].tolist() == [500]


def test_id_map_drops_rows_without_a_tmdb_id(tmp_path):
    # movieId 20 has no tmdbId; its rating must be dropped, not mis-keyed.
    ratings = _write(tmp_path, [(1, 10, 5.0, 1_600_000_000), (1, 20, 9.0, 1_600_000_000)])
    id_map = load_movie_id_map(_write_links(tmp_path, [(10, "tt1", 500)]))
    daily = aggregate_user_ratings(ratings, id_map=id_map)
    assert daily["title_id"].tolist() == [500]


def test_load_movie_id_map_missing_file_raises(tmp_path):
    with pytest.raises(FileNotFoundError):
        load_movie_id_map(tmp_path / "nope.csv")
