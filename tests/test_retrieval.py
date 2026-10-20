"""Tests for the metadata retrieval corpus (offline; no model/database)."""

from __future__ import annotations

from insights_api.services.nl2sql.documents import build_corpus, render_context


def test_corpus_covers_schema_glossary_and_examples():
    kinds = {doc.kind for doc in build_corpus()}
    assert kinds == {"schema", "glossary", "example"}


def test_corpus_includes_examples_with_sql():
    examples = [doc for doc in build_corpus() if doc.kind == "example"]
    assert len(examples) >= 20
    assert all(doc.sql for doc in examples)


def test_render_context_includes_example_sql():
    examples = [doc for doc in build_corpus() if doc.kind == "example"][:2]
    assert "SQL:" in render_context(examples)
