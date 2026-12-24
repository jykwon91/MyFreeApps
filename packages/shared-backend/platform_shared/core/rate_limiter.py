"""``RateLimiter``: a pure per-key sliding-window limiter (no settings, no DB, no logger).

Its 429 uses the shared ``RATE_LIMIT_GENERIC_DETAIL``, so per-IP,
account-lockout and registration gates all return a byte-identical body; any
difference would let an attacker probe whether an account is locked.

State is in-process, so each worker counts on its own. The login-throttle
factories built on it are in ``platform_shared.core.rate_limit``, which also
re-exports this class.
"""
from __future__ import annotations

import math
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Optional

from fastapi import HTTPException

from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL


@dataclass(slots=True)
class _BucketConfig:
    max_attempts: int
    window_seconds: int


@dataclass
class _Bucket:
    # Oldest first: time.monotonic() never goes back, so expired attempts are always at the left.
    timestamps: deque[float] = field(default_factory=deque)


class RateLimiter:
    """Per-key sliding-window rate limiter.

    Usage::

        limiter = RateLimiter(max_attempts=10, window_seconds=300)
        limiter.check(client_network_key(request))  # raises HTTPException(429) on over-limit

    The 429 ``detail`` is intentionally generic
    (``RATE_LIMIT_GENERIC_DETAIL``) so callers cannot distinguish which
    gate fired.
    """

    def __init__(self, max_attempts: int, window_seconds: int) -> None:
        self._config = _BucketConfig(max_attempts, window_seconds)
        self._buckets: dict[str, _Bucket] = {}
        self._lock = threading.Lock()

    @property
    def max_attempts(self) -> int:
        """How many attempts a key gets per window."""
        return self._config.max_attempts

    @property
    def window_seconds(self) -> int:
        return self._config.window_seconds

    def _cleanup_bucket(self, bucket: _Bucket, now: float) -> None:
        cutoff = now - self._config.window_seconds
        while bucket.timestamps and bucket.timestamps[0] <= cutoff:
            bucket.timestamps.popleft()

    def retry_after_seconds(self, key: str) -> Optional[int]:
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
            if len(bucket.timestamps) < self._config.max_attempts:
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
            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = _Bucket()
                self._buckets[key] = bucket
            self._cleanup_bucket(bucket, now)
            if len(bucket.timestamps) >= self._config.max_attempts:
                return False
            bucket.timestamps.append(now)

            # Periodic cleanup of stale keys to bound memory.
            if len(self._buckets) > 100:
                stale_keys = [
                    k for k, b in self._buckets.items()
                    if not b.timestamps or b.timestamps[-1] < now - self._config.window_seconds
                ]
                for k in stale_keys:
                    del self._buckets[k]
            return True

    def check(self, key: str) -> None:
        """Record an attempt and raise 429 if over limit."""
        if not self.try_acquire(key):
            raise HTTPException(
                status_code=429,
                detail=RATE_LIMIT_GENERIC_DETAIL,
            )
