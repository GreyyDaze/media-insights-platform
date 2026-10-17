"""Tests for the semantic layer (glossary mapping)."""

from __future__ import annotations

from insights_api.services.nl2sql.semantic import GLOSSARY, normalize_question


def test_glossary_has_at_least_twenty_terms():
    assert len(GLOSSARY) >= 20
    keys = [term.key for term in GLOSSARY]
    assert len(keys) == len(set(keys))  # no duplicate keys


def test_business_terms_are_normalized():
    result = normalize_question("best roi low budget films")
    matched = {match.term.key for match in result.matches}
    assert {"roi", "best_roi", "low_budget"} <= matched
    assert len(result.assumptions) >= 2
    assert "low-budget" in " ".join(result.assumptions).lower()


def test_question_without_terms_matches_nothing():
    result = normalize_question("show me the data")
    assert result.matches == []
    assert result.render() == ""


def test_word_boundaries_prevent_false_positives():
    # "roister" contains "roi" but is not the business term.
    result = normalize_question("roister about")
    assert all(match.term.key != "roi" for match in result.matches)


def test_rendered_context_includes_definitions():
    result = normalize_question("revenue seasonality by month")
    assert "definitions" in result.render().lower()
    assert "month" in result.render().lower()
