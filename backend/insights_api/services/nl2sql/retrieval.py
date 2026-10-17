"""Retrieval over the metadata corpus (RAG).

The default backend embeds the tiny corpus in memory and ranks by cosine
similarity. A pgvector backend is provided for parity with the plan and for
larger corpora; it is selected via ``NL2SQL_RETRIEVAL_BACKEND=pgvector`` and
reads the ``nl2sql_documents`` table that :func:`index_documents` populates.

Both backends satisfy the same :class:`Retriever` protocol, so the pipeline —
and its tests — do not care which one is active.
"""

from __future__ import annotations

import logging
from collections.abc import Sequence
from typing import Protocol

from sqlalchemy import Engine, text

from .documents import RetrievedDoc, build_corpus
from .embedding import Embedder, build_embedder

log = logging.getLogger(__name__)

_VECTOR_TABLE = "nl2sql_documents"


class Retriever(Protocol):
    def retrieve(self, query: str, k: int = 6) -> list[RetrievedDoc]: ...


class NullRetriever:
    """Used when retrieval is disabled; returns no context."""

    def retrieve(self, query: str, k: int = 6) -> list[RetrievedDoc]:
        return []


def _dot(a: Sequence[float], b: Sequence[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=True))


class InMemoryRetriever:
    """Cosine similarity over an in-process embedding matrix."""

    def __init__(
        self, embedder: Embedder, docs: Sequence[RetrievedDoc] | None = None
    ) -> None:
        self.embedder = embedder
        self.docs = list(docs) if docs is not None else list(build_corpus())
        self._matrix = embedder.embed([doc.text for doc in self.docs]) if self.docs else []

    def retrieve(self, query: str, k: int = 6) -> list[RetrievedDoc]:
        if not self.docs:
            return []
        query_vector = self.embedder.embed_one(query)
        scored = [
            (_dot(query_vector, vector), doc)
            for vector, doc in zip(self._matrix, self.docs, strict=True)
        ]
        scored.sort(key=lambda item: item[0], reverse=True)
        return [doc for score, doc in scored[:k] if score > 0]


class PgVectorRetriever:
    """k-NN over a pgvector table (requires the ``vector`` extension)."""

    def __init__(self, engine: Engine, embedder: Embedder) -> None:
        self.engine = engine
        self.embedder = embedder

    def retrieve(self, query: str, k: int = 6) -> list[RetrievedDoc]:
        vector = "[" + ",".join(f"{v:.6f}" for v in self.embedder.embed_one(query)) + "]"
        sql = text(
            f"SELECT doc_id, kind, title, body, sql FROM {_VECTOR_TABLE} "
            "ORDER BY embedding <=> CAST(:vec AS vector) LIMIT :k"
        )
        with self.engine.connect() as conn:
            rows = conn.execute(sql, {"vec": vector, "k": k}).fetchall()
        return [
            RetrievedDoc(doc_id=r[0], kind=r[1], title=r[2], text=r[3], sql=r[4])
            for r in rows
        ]


def ensure_vector_schema(engine: Engine, dim: int) -> None:
    """Create the pgvector extension + documents table (idempotent)."""
    ddl = (
        "CREATE EXTENSION IF NOT EXISTS vector;"
        f"CREATE TABLE IF NOT EXISTS {_VECTOR_TABLE} ("
        "  doc_id TEXT PRIMARY KEY,"
        "  kind TEXT NOT NULL,"
        "  title TEXT NOT NULL,"
        "  body TEXT NOT NULL,"
        f"  embedding vector({dim})"
        ");"
    )
    with engine.begin() as conn:
        conn.exec_driver_sql(ddl)


def index_documents(
    engine: Engine, embedder: Embedder, docs: Sequence[RetrievedDoc] | None = None
) -> int:
    """Embed and upsert the corpus into pgvector. Returns the document count."""
    docs = list(docs) if docs is not None else list(build_corpus())
    ensure_vector_schema(engine, embedder.dim)
    vectors = embedder.embed([doc.text for doc in docs])
    with engine.begin() as conn:
        for doc, vector in zip(docs, vectors, strict=True):
            literal = "[" + ",".join(f"{v:.6f}" for v in vector) + "]"
            conn.execute(
                text(
                    f"INSERT INTO {_VECTOR_TABLE} (doc_id, kind, title, body, embedding) "
                    "VALUES (:doc_id, :kind, :title, :body, CAST(:vec AS vector)) "
                    "ON CONFLICT (doc_id) DO UPDATE SET kind = EXCLUDED.kind, "
                    "title = EXCLUDED.title, body = EXCLUDED.body, "
                    "embedding = EXCLUDED.embedding"
                ),
                {
                    "doc_id": doc.doc_id,
                    "kind": doc.kind,
                    "title": doc.title,
                    "body": doc.text,
                    "vec": literal,
                },
            )
    log.info("Indexed %d NL->SQL documents into pgvector.", len(docs))
    return len(docs)


def build_retriever(
    *,
    enabled: bool = True,
    backend: str = "memory",
    embedding_backend: str = "hashing",
    dim: int = 256,
    engine: Engine | None = None,
) -> Retriever:
    """Construct the configured retriever (defaults to in-memory, offline)."""
    if not enabled:
        return NullRetriever()
    embedder = build_embedder(embedding_backend, dim)
    if backend == "pgvector":
        if engine is None:
            raise ValueError("pgvector retrieval requires a database engine.")
        return PgVectorRetriever(engine, embedder)
    return InMemoryRetriever(embedder)
