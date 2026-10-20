"""Text embeddings for retrieval.

Local ONNX embeddings via ``fastembed`` (a base dependency). Embeddings are only
ever computed for the small metadata corpus and the user's question — never for
the data warehouse.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol

MODEL_NAME = "BAAI/bge-small-en-v1.5"
MODEL_DIM = 384


class Embedder(Protocol):
    dim: int

    def embed(self, texts: Sequence[str]) -> list[list[float]]: ...

    def embed_one(self, text: str) -> list[float]: ...


class FastEmbedEmbedder:
    """Local ONNX embeddings via ``fastembed`` (lazy import)."""

    def __init__(self, model_name: str = MODEL_NAME) -> None:
        try:
            from fastembed import TextEmbedding
        except ImportError as exc:  # pragma: no cover - dependency is required
            raise RuntimeError(
                "fastembed is required for NL->SQL retrieval but is not installed."
            ) from exc
        self._model = TextEmbedding(model_name=model_name)
        self.dim = MODEL_DIM

    def embed(self, texts: Sequence[str]) -> list[list[float]]:
        return [list(map(float, vec)) for vec in self._model.embed(list(texts))]

    def embed_one(self, text: str) -> list[float]:
        return self.embed([text])[0]


def build_embedder(backend: str = "fastembed") -> Embedder:
    if backend != "fastembed":
        raise RuntimeError(
            f"Unsupported NL2SQL_EMBEDDING_BACKEND={backend!r}; only 'fastembed' is supported."
        )
    return FastEmbedEmbedder()
