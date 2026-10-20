"""Redis-backed fixed-window rate limiting for expensive endpoints.

The Ask endpoint calls an LLM and can hit BigQuery, so it is the one place
where an unlimited public API could burn real spend. A fixed-window counter is
enough: cheap, atomic via ``INCR``, and self-expiring. Failure to reach Redis
is treated as "allow" so a limiter outage never takes the API down.
"""

from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass
from typing import Any, Protocol

from .config import ApiSettings

log = logging.getLogger(__name__)

_SAFE_IDENTITY = re.compile(r"[^A-Za-z0-9.:_-]")


@dataclass(frozen=True)
class RateLimitDecision:
    allowed: bool
    limit: int
    remaining: int
    retry_after: int


class RateLimiter(Protocol):
    def check(self, identity: str) -> RateLimitDecision: ...


class RedisRateLimiter:
    """Allow ``limit`` requests per rolling window bucket, per identity."""

    def __init__(self, client: Any, limit: int, window_seconds: int = 60) -> None:
        if limit < 1:
            raise ValueError("limit must be >= 1")
        self._client = client
        self._limit = limit
        self._window = window_seconds

    def check(self, identity: str) -> RateLimitDecision:
        window = self._window
        now = int(time.time())
        bucket = now // window
        key = f"insights:ratelimit:{identity}:{bucket}"
        retry_after = window - (now % window)

        try:
            count = int(self._client.incr(key))
            if count == 1:
                self._client.expire(key, window)
        except Exception as exc:  # pragma: no cover - connectivity dependent
            log.warning("Rate limiter unavailable, allowing request: %s", exc)
            return RateLimitDecision(True, self._limit, self._limit, retry_after)

        return RateLimitDecision(
            allowed=count <= self._limit,
            limit=self._limit,
            remaining=max(0, self._limit - count),
            retry_after=retry_after,
        )


def client_identity(headers: Any, client_host: str | None) -> str:
    """Best-effort client identity: first forwarded hop, else peer address."""
    forwarded = headers.get("x-forwarded-for") if headers is not None else None
    raw = forwarded.split(",")[0].strip() if forwarded else (client_host or "")
    cleaned = _SAFE_IDENTITY.sub("", raw)
    return cleaned or "unknown"


def build_rate_limiter(settings: ApiSettings) -> RateLimiter | None:
    """Build the Ask limiter, or return ``None`` when it is disabled."""
    if not settings.ask_rate_limit_enabled or settings.ask_rate_limit_per_minute < 1:
        return None

    import redis

    client = redis.Redis.from_url(settings.redis_url, decode_responses=True, socket_timeout=2)
    try:
        client.ping()
    except Exception as exc:  # pragma: no cover - connectivity dependent
        log.warning("Rate limiter disabled: Redis unreachable (%s)", exc)
        return None
    return RedisRateLimiter(client, settings.ask_rate_limit_per_minute)
