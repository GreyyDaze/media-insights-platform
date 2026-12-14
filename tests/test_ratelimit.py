"""Tests for the Redis fixed-window rate limiter (offline)."""

from __future__ import annotations

from insights_api.ratelimit import RedisRateLimiter, client_identity


class FakeRedis:
    """Minimal INCR/EXPIRE surface used by the limiter."""

    def __init__(self) -> None:
        self.counts: dict[str, int] = {}
        self.ttls: dict[str, int] = {}

    def incr(self, key: str) -> int:
        self.counts[key] = self.counts.get(key, 0) + 1
        return self.counts[key]

    def expire(self, key: str, seconds: int) -> None:
        self.ttls[key] = seconds


class BrokenRedis:
    def incr(self, key: str) -> int:
        raise ConnectionError("down")

    def expire(self, key: str, seconds: int) -> None:  # pragma: no cover
        raise ConnectionError("down")


def test_allows_up_to_limit_then_blocks():
    limiter = RedisRateLimiter(FakeRedis(), limit=2, window_seconds=60)
    assert limiter.check("1.2.3.4").allowed is True
    assert limiter.check("1.2.3.4").allowed is True
    blocked = limiter.check("1.2.3.4")
    assert blocked.allowed is False
    assert blocked.remaining == 0
    assert 0 < blocked.retry_after <= 60


def test_limits_are_per_identity():
    limiter = RedisRateLimiter(FakeRedis(), limit=1, window_seconds=60)
    assert limiter.check("a").allowed is True
    assert limiter.check("b").allowed is True


def test_falls_back_to_in_process_limit_when_redis_is_unreachable():
    limiter = RedisRateLimiter(BrokenRedis(), limit=1)
    assert limiter.check("fallback-a").allowed is True
    assert limiter.check("fallback-a").allowed is False


def test_client_identity_uses_last_forwarded_hop():
    # The first hop is client-supplied and spoofable; the last is the proxy's.
    assert client_identity({"x-forwarded-for": "9.9.9.9, 10.0.0.1"}, "127.0.0.1") == "10.0.0.1"
    assert client_identity({}, "127.0.0.1") == "127.0.0.1"
    assert client_identity({"x-forwarded-for": "  "}, None) == "unknown"
