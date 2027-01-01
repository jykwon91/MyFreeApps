"""``RateLimiter``: a pure per-key sliding-window limiter (no settings, no DB, no logger).

Its 429 uses the shared ``RATE_LIMIT_GENERIC_DETAIL``, so per-IP,
account-lockout and registration gates all return a byte-identical body; any
difference would let an attacker probe whether an account is locked.

State is in-process, so each worker counts on its own. Keys are kept in the
order they were last charged, so the ones a whole window old are always at the
front: each charge drops those (costing only what expired, never a scan of
every key), and past ``RATE_LIMITER_MAX_KEYS`` the key charged longest ago is
forgotten. That eviction fails open for that key (it starts a fresh budget)
rather than refusing every new caller once the table is full, which would let
one caller with many addresses lock everyone else out; a ``ClientNetworkLimiter``'s
/48 tier still caps a caller rotating /64s inside one /48, since they all share
that one key, which stays recently charged. The login-throttle
factories built on it are in ``platform_shared.core.rate_limit``, which also
re-exports this class.
"""
from __future__ import annotations

import math
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass, field

from fastapi import HTTPException

from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL
from platform_shared.core.rate_limiter_constants import RATE_LIMITER_MAX_KEYS


@dataclass(slots=True)
class _BucketConfig:
    max_attempts: int
    window_seconds: int


@dataclass(slots=True)
class _Bucket:
    """One key's attempts, oldest first: time.monotonic() never goes back, so expired ones are at the left.

    The live attempts are ``timestamps[start:]``. Expiring one moves ``start`` on
    instead of shifting the list, and the dead prefix is cut once it is half the
    list, so a large budget stays O(1) a charge. A plain list (not a deque) keeps a
    one-attempt key small: see ``RATE_LIMITER_MAX_KEYS``.
    """

    timestamps: list[float] = field(default_factory=list)
    start: int = 0

    def live(self) -> int:
        return len(self.timestamps) - self.start

    def newest(self) -> float | None:
        return self.timestamps[-1] if self.live() else None

    def expire_through(self, cutoff: float) -> None:
        timestamps = self.timestamps
        start = self.start
        while start < len(timestamps) and timestamps[start] <= cutoff:
            start += 1
        if start and start * 2 >= len(timestamps):
            del timestamps[:start]
            start = 0
        self.start = start


class RateLimiter:
    """Per-key sliding-window rate limiter.

    Usage::

        limiter = RateLimiter(max_attempts=10, window_seconds=300)
        limiter.check(client_network_key(request))  # raises HTTPException(429) on over-limit

    The 429 ``detail`` is intentionally generic
    (``RATE_LIMIT_GENERIC_DETAIL``) so callers cannot distinguish which
    gate fired.
    """

    def __init__(self, max_attempts: int, window_seconds: int, *, max_keys: int = RATE_LIMITER_MAX_KEYS) -> None:
        if max_attempts < 1:
            raise ValueError(f"max_attempts must be at least 1, got {max_attempts}")
        if max_keys < 1:
            raise ValueError(f"max_keys must be at least 1, got {max_keys}")
        self._config = _BucketConfig(max_attempts, window_seconds)
        # Least recently charged first; a refused try doesn't count as a charge.
        self._buckets: OrderedDict[str, _Bucket] = OrderedDict()
        self._max_keys = max_keys
        self._lock = threading.Lock()

    @property
    def max_attempts(self) -> int:
        """How many attempts a key gets per window."""
        return self._config.max_attempts

    @property
    def window_seconds(self) -> int:
        return self._config.window_seconds

    def _cleanup_bucket(self, bucket: _Bucket, now: float) -> None:
        bucket.expire_through(now - self._config.window_seconds)

    def retry_after_seconds(self, key: str) -> int | None:
        """Seconds until ``key`` may try again, or None when it isn't limited.

        Read-only: records nothing. Lets a caller send ``Retry-After`` on its
        429, or refuse a request up front while a key is limited.
        """
        now = time.monotonic()
        with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                return None
            self._cleanup_bucket(bucket, now)
            if bucket.live() < self._config.max_attempts:
                return None
            oldest = bucket.timestamps[-self._config.max_attempts]
            return max(1, math.ceil(oldest + self._config.window_seconds - now))

    def reset(self) -> None:
        """Forget every recorded attempt, for every key.

        For test-mode helpers: an E2E run sends every request from one IP,
        so specs would otherwise spend each other's sign-in allowance.
        """
        with self._lock:
            self._buckets.clear()

    def try_acquire(self, key: str) -> bool:
        """Record an attempt if ``key`` is under its limit. False (nothing recorded) when it isn't.

        For limits that must not answer 429, such as capping work done for one
        sender while still acknowledging the request.
        """
        now = time.monotonic()
        with self._lock:
            self._drop_expired_keys(now)
            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = _Bucket()
                self._buckets[key] = bucket
                while len(self._buckets) > self._max_keys:
                    self._buckets.popitem(last=False)
            self._cleanup_bucket(bucket, now)
            if bucket.live() >= self._config.max_attempts:
                return False
            bucket.timestamps.append(now)
            self._buckets.move_to_end(key)
            return True

    def _drop_expired_keys(self, now: float) -> None:
        """Forget keys whose last charge is a window old. They sit at the front, so this stops at the first live one."""
        cutoff = now - self._config.window_seconds
        while self._buckets:
            newest = next(iter(self._buckets.values())).newest()
            if newest is not None and newest > cutoff:
                return
            self._buckets.popitem(last=False)

    def check(self, key: str) -> None:
        """Record an attempt and raise 429 if over limit."""
        if not self.try_acquire(key):
            raise HTTPException(
                status_code=429,
                detail=RATE_LIMIT_GENERIC_DETAIL,
            )
