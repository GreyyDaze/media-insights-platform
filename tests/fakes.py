"""Test doubles for the API.

These are deliberately *not* importable from the application package: the
production runtime requires Redis, an LLM key and a real data source. Tests
inject these doubles through ``create_app(runtime=...)`` or by passing them
directly to the pipeline functions.
"""

from __future__ import annotations

import json
import time
from typing import Any

from insights_api.services.nl2sql.documents import RetrievedDoc


class MemoryCache:
    """Tiny TTL cache standing in for Redis in tests."""

    name = "memory"

    def __init__(self, max_entries: int = 512) -> None:
        self._store: dict[str, tuple[float, str]] = {}
        self._max_entries = max_entries

    def get(self, key: str) -> Any | None:
        entry = self._store.get(key)
        if entry is None:
            return None
        expires_at, payload = entry
        if expires_at < time.monotonic():
            self._store.pop(key, None)
            return None
        return json.loads(payload)

    def set(self, key: str, value: Any, ttl_seconds: int) -> None:
        if ttl_seconds <= 0:
            return
        if len(self._store) >= self._max_entries:
            oldest = min(self._store, key=lambda k: self._store[k][0])
            self._store.pop(oldest, None)
        self._store[key] = (time.monotonic() + ttl_seconds, json.dumps(value, default=str))

    def ping(self) -> bool:
        return True


class NullRetriever:
    """Retriever that returns no context (RAG disabled)."""

    def retrieve(self, query: str, k: int = 6) -> list[RetrievedDoc]:
        return []
