"""Response cache backed by Redis.

The API is read-heavy and the materialized views are stable between loads, so
responses are cached for a short TTL. Redis is a required dependency: if it is
unreachable the service fails fast at startup rather than silently degrading.
"""

from __future__ import annotations

import json
import logging
from typing import Any, Protocol

from .config import ApiSettings

log = logging.getLogger(__name__)


class Cache(Protocol):
    name: str

    def get(self, key: str) -> Any | None: ...
    def set(self, key: str, value: Any, ttl_seconds: int) -> None: ...
    def ping(self) -> bool: ...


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
    """Connect to Redis, raising if it is unreachable (required dependency)."""
    import redis

    client = redis.Redis.from_url(settings.redis_url, decode_responses=True, socket_timeout=2)
    try:
        client.ping()
    except Exception as exc:
        raise RuntimeError(
            f"Redis is required but unreachable at {settings.redis_url!r}: {exc}"
        ) from exc
    log.info("Cache: Redis at %s", settings.redis_url)
    return RedisCache(client)


def cache_key(path: str, params: dict[str, Any]) -> str:
    """Stable cache key from a request path and its query parameters.

    The ``vN`` namespace MUST be bumped whenever a cached response shape or
    computation changes: Redis survives deployments, so without this an old
    payload can be served to new code (it once served ``roi_sample: 0`` after
    a deploy changed the overview query).
    """
    encoded = json.dumps(params, sort_keys=True, default=str)
    return f"insights:v2:{path}?{encoded}"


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
