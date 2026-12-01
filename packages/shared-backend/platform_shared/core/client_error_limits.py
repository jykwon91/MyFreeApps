"""The in-process state of one app's ``POST /errors``: each sender's limit, which hourly caps are full, and when a warning was last logged.

Each app makes one in ``app/api/client_errors.py`` and hands it to
``build_client_errors_router``; test helpers call ``reset``. Every API worker
has its own, so a sender's limit, the remembered caps and the once-an-hour
warnings are per worker. The app-wide caps are counted in the table, not here
(``client_error_report_service``): this only remembers, once the table says a
cap is full, until when it stays full, so a flood is refused without a query.
"""
from __future__ import annotations

import threading
import time
import uuid
from datetime import datetime

from fastapi import Request

from platform_shared.core.client_error_cap import ClientErrorCap
from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR,
    CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR,
    CLIENT_ERROR_RATE_WINDOW_SECONDS,
    CLIENT_ERROR_USER_MAX_PER_HOUR,
)
from platform_shared.core.client_error_sender_limit import ClientErrorSenderLimit
from platform_shared.core.rate_limit import ClientNetworkLimiter, RateLimiter


class ClientErrorLimits:
    """Per user when signed in; per client network, and the IPv6 /48 around it, when signed out."""

    def __init__(self) -> None:
        self.user = RateLimiter(CLIENT_ERROR_USER_MAX_PER_HOUR, CLIENT_ERROR_RATE_WINDOW_SECONDS)
        self.anonymous = ClientNetworkLimiter(
            CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR,
            CLIENT_ERROR_RATE_WINDOW_SECONDS,
            wide_max_attempts=CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR,
        )
        self._full_until: dict[ClientErrorCap, datetime] = {}
        self._logged_at: dict[ClientErrorCap | ClientErrorSenderLimit, float] = {}
        self._lock = threading.Lock()

    def sender_is_limited(self, user_id: uuid.UUID | None, request: Request) -> bool:
        """True while the sender has used their own limit. Records nothing."""
        if user_id is not None:
            return self.user.retry_after_seconds(str(user_id)) is not None
        return self.anonymous.retry_after_seconds(request) is not None

    @staticmethod
    def sender_limit_kind(user_id: uuid.UUID | None) -> ClientErrorSenderLimit:
        """Which of the two sender limits applies to a report from ``user_id`` (None when signed out)."""
        return ClientErrorSenderLimit.SIGNED_OUT if user_id is None else ClientErrorSenderLimit.SIGNED_IN

    def charge_sender(self, user_id: uuid.UUID | None, request: Request) -> None:
        """Count one report against the sender's own limit; raise 429 when it is full."""
        if user_id is not None:
            self.user.check(str(user_id))
        else:
            self.anonymous.check(request)

    def cap_is_full(self, cap: ClientErrorCap, now: datetime) -> bool:
        """True while ``now`` is no later than the moment ``remember_full_cap`` last gave for ``cap``."""
        with self._lock:
            full_until = self._full_until.get(cap)
        return full_until is not None and now <= full_until

    def remember_full_cap(self, cap: ClientErrorCap, until: datetime) -> None:
        """Remember that the table says ``cap`` is full through ``until``.

        Raises ``ValueError`` for ``SIGNED_OUT_ROWS``: the row ceiling is never refused, so there is nothing to remember.
        """
        if cap is ClientErrorCap.SIGNED_OUT_ROWS:
            raise ValueError(f"The {cap.value} cap makes room instead of refusing, so it is never remembered as full")
        with self._lock:
            self._full_until[cap] = until

    def first_time_this_window(self, limit: ClientErrorCap | ClientErrorSenderLimit) -> bool:
        """True the first time ``limit`` trips in each rate window, so a flood logs one warning, not one per request."""
        now = time.monotonic()
        with self._lock:
            logged_at = self._logged_at.get(limit)
            if logged_at is not None and now - logged_at < CLIENT_ERROR_RATE_WINDOW_SECONDS:
                return False
            self._logged_at[limit] = now
            return True

    def reset(self) -> None:
        """Forget every sender's attempts, every remembered cap and every logged warning. For test-mode helpers."""
        self.user.reset()
        self.anonymous.reset()
        with self._lock:
            self._full_until.clear()
            self._logged_at.clear()


__all__ = ["ClientErrorLimits"]
