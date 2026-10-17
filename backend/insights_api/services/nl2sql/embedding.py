"""Text embeddings for retrieval, with an offline default.

Two backends implement the same one-method interface:

* :class:`HashingEmbedder` — deterministic feature hashing (bag of words into a
  fixed number of buckets, L2-normalised). No model download, no network, no
  API cost; enough to retrieve the right schema/example for a keyword-heavy
  analytics question, and the test suite's default.
* :class:`FastEmbedEmbedder` — optional local ONNX embeddings (``fastembed``)
  for higher-quality semantic recall. Imported lazily so the default install
  stays lean.

Embeddings are only ever computed for the small metadata corpus and the user's
question — never for the data warehouse.
"""

from __future__ import annotations

import hashlib
import math
import re
from collections.abc import Sequence
from typing import Protocol

_TOKEN = re.compile(r"[a-z0-9]+")


class Embedder(Protocol):
    dim: int

    def embed(self, texts: Sequence[str]) -> list[list[float]]: ...


def _l2_normalize(vector: list[float]) -> list[float]:
    norm = math.sqrt(sum(value * value for value in vector))
    if norm == 0:
        return vector
    return [value / norm for value in vector]


class HashingEmbedder:
    """Deterministic, dependency-free embeddings via feature hashing."""

    def __init__(self, dim: int = 256) -> None:
        if dim <= 0:
            raise ValueError("dim must be positive")
        self.dim = dim

    def _bucket(self, token: str) -> int:
        digest = hashlib.md5(token.encode("utf-8")).digest()
        return int.from_bytes(digest[:4], "big") % self.dim

    def embed(self, texts: Sequence[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for text in texts:
            vector = [0.0] * self.dim
            for token in _TOKEN.findall(text.lower()):
                vector[self._bucket(token)] += 1.0
            vectors.append(_l2_normalize(vector))
        return vectors

    def embed_one(self, text: str) -> list[float]:
        return self.embed([text])[0]


class FastEmbedEmbedder:
    """Optional local ONNX embeddings via ``fastembed`` (lazy import)."""

    def __init__(self, model_name: str = "BAAI/bge-small-en-v1.5") -> None:
        try:
            from fastembed import TextEmbedding
        except ImportError as exc:  # pragma: no cover - optional dependency
            raise RuntimeError(
                "NL2SQL_EMBEDDING_BACKEND=fastembed requires the 'fastembed' extra: "
                'pip install -e ".[rag]"'
            ) from exc
        self._model = TextEmbedding(model_name=model_name)
        self.dim = 384

    def embed(self, texts: Sequence[str]) -> list[list[float]]:
        return [list(map(float, vec)) for vec in self._model.embed(list(texts))]

    def embed_one(self, text: str) -> list[float]:
        return self.embed([text])[0]


def build_embedder(backend: str, dim: int = 256) -> Embedder:
    if backend == "fastembed":
        return FastEmbedEmbedder()
    return HashingEmbedder(dim=dim)
