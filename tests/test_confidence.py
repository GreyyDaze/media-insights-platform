"""Tests for deterministic confidence scoring."""

from __future__ import annotations

from insights_api.services.nl2sql.confidence import score_confidence


def _score(**overrides):
    base = dict(columns=["genre", "median_roi"], tables={"mv_genre_roi"},
                modified=False, assumptions=[], row_count=5)
    base.update(overrides)
    return score_confidence(**base)


def test_simple_result_is_high():
    assert _score() == "high"


def test_empty_result_is_low():
    assert _score(row_count=0) == "low"


def test_two_assumptions_is_low():
    # Ambiguity beats everything except an empty result.
    assert _score(assumptions=["a", "b"], row_count=10) == "low"


def test_single_assumption_is_medium():
    assert _score(assumptions=["a"]) == "medium"


def test_join_is_medium():
    assert _score(tables={"titles", "title_genres"}) == "medium"


def test_wide_projection_is_medium():
    assert _score(columns=["a", "b", "c", "d", "e", "f"]) == "medium"


def test_modified_query_is_medium():
    assert _score(modified=True) == "medium"
