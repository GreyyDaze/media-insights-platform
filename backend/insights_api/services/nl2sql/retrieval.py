"""Retrieval over the metadata corpus (RAG).

The corpus is embedded with ``fastembed`` and stored in the serving Postgres via
the ``pgvector`` extension (``nl2sql_documents``). :func:`index_documents`
populates it; :class:`PgVectorRetriever` runs k-NN over it.

When RAG is disabled the caller simply passes no retriever to the pipeline.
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
        "  sql TEXT,"
        f"  embedding vector({dim})"
        ");"
        f"ALTER TABLE {_VECTOR_TABLE} ADD COLUMN IF NOT EXISTS sql TEXT;"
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
                    f"INSERT INTO {_VECTOR_TABLE} "
                    "(doc_id, kind, title, body, sql, embedding) "
                    "VALUES (:doc_id, :kind, :title, :body, :sql, CAST(:vec AS vector)) "
                    "ON CONFLICT (doc_id) DO UPDATE SET kind = EXCLUDED.kind, "
                    "title = EXCLUDED.title, body = EXCLUDED.body, "
                    "sql = EXCLUDED.sql, embedding = EXCLUDED.embedding"
                ),
                {
                    "doc_id": doc.doc_id,
                    "kind": doc.kind,
                    "title": doc.title,
                    "body": doc.text,
                    "sql": doc.sql,
                    "vec": literal,
                },
            )
    log.info("Indexed %d NL->SQL documents into pgvector.", len(docs))
    return len(docs)


def build_retriever(
    *,
    backend: str = "pgvector",
    embedding_backend: str = "fastembed",
    engine: Engine | None = None,
) -> Retriever:
    """Construct the pgvector retriever, indexing the corpus so it is ready."""
    if backend != "pgvector":
        raise RuntimeError(
            f"Unsupported NL2SQL_RETRIEVAL_BACKEND={backend!r}; only 'pgvector' is supported."
        )
    if engine is None:
        raise ValueError("pgvector retrieval requires a database engine.")
    embedder = build_embedder(embedding_backend)
    index_documents(engine, embedder)
    return PgVectorRetriever(engine, embedder)
