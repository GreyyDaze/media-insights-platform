"""Response cache with a Redis backend and an in-process fallback.

The API is read-heavy and the materialized views are stable between loads, so
responses are cached for a short TTL. If Redis is unreachable the service keeps
working with a small in-memory cache (logged once), which also keeps the test
suite dependency-free.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Any, Protocol

from .config import ApiSettings

log = logging.getLogger(__name__)


class Cache(Protocol):
    name: str

    def get(self, key: str) -> Any | None: ...
    def set(self, key: str, value: Any, ttl_seconds: int) -> None: ...
    def ping(self) -> bool: ...


class MemoryCache:
    """Tiny TTL cache used when Redis is unavailable."""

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
            # Evict the soonest-to-expire entry.
            oldest = min(self._store, key=lambda k: self._store[k][0])
            self._store.pop(oldest, None)
        self._store[key] = (time.monotonic() + ttl_seconds, json.dumps(value, default=str))

    def ping(self) -> bool:
        return True


class RedisCache:
    name = "redis"

    def __init__(self, client: Any) -> None:
        self._client = client

    def get(self, key: str) -> Any | None:
        raw = self._client.get(key)
        return None if raw is None else json.loads(raw)

    def set(self, key: str, value: Any, ttl_seconds: int) -> None:
        if ttl_seconds <= 0:
            return
        self._client.set(key, json.dumps(value, default=str), ex=ttl_seconds)

    def ping(self) -> bool:
        try:
            return bool(self._client.ping())
        except Exception:  # pragma: no cover - connectivity dependent
            return False


def build_cache(settings: ApiSettings) -> Cache:
    """Return a Redis cache if reachable, otherwise an in-memory cache."""
    if not settings.cache_enabled:
        return MemoryCache(max_entries=0)

    try:
        import redis

        client = redis.Redis.from_url(settings.redis_url, decode_responses=True, socket_timeout=1)
        client.ping()
        log.info("Cache: Redis at %s", settings.redis_url)
        return RedisCache(client)
    except Exception as exc:  # pragma: no cover - depends on environment
        log.warning("Cache: Redis unavailable (%s); using in-memory cache.", exc)
        return MemoryCache()


def cache_key(path: str, params: dict[str, Any]) -> str:
    """Stable cache key from a request path and its query parameters."""
    encoded = json.dumps(params, sort_keys=True, default=str)
    return f"insights:v1:{path}?{encoded}"


def get_or_set(
    cache: Cache,
    key: str,
    ttl_seconds: int,
    producer: Any,
) -> Any:
    cached = cache.get(key)
    if cached is not None:
        return cached
    value = producer()
    cache.set(key, value, ttl_seconds)
    return value
