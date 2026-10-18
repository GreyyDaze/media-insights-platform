"""Tests for the metadata retrieval corpus and in-memory retriever."""

from __future__ import annotations

from fakes import NullRetriever
from insights_api.services.nl2sql.documents import build_corpus, render_context
from insights_api.services.nl2sql.embedding import HashingEmbedder
from insights_api.services.nl2sql.retrieval import InMemoryRetriever


def test_corpus_covers_schema_glossary_and_examples():
    kinds = {doc.kind for doc in build_corpus()}
    assert kinds == {"schema", "glossary", "example"}


def test_corpus_includes_examples_with_sql():
    examples = [doc for doc in build_corpus() if doc.kind == "example"]
    assert len(examples) >= 20
    assert all(doc.sql for doc in examples)


def test_retriever_returns_relevant_documents():
    retriever = InMemoryRetriever(HashingEmbedder(dim=512))
    docs = retriever.retrieve("genre market share over time", k=5)
    assert docs
    joined = " ".join(doc.text.lower() for doc in docs)
    assert "market_share" in joined or "market share" in joined


def test_retriever_respects_k():
    retriever = InMemoryRetriever(HashingEmbedder(dim=256))
    assert len(retriever.retrieve("roi", k=3)) <= 3


def test_null_retriever_returns_nothing():
    assert NullRetriever().retrieve("anything", k=5) == []


def test_render_context_includes_example_sql():
    retriever = InMemoryRetriever(HashingEmbedder(dim=512))
    docs = retriever.retrieve("top rated titles", k=4)
    assert "SQL:" in render_context(docs)
