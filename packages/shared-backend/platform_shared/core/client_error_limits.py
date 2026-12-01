"""The in-process state of one app's ``POST /errors``: each sender's limit, and when a cap was last logged.

Each app makes one in ``app/api/client_errors.py`` and hands it to
``build_client_errors_router``; test helpers call ``reset``. Every API worker
has its own, so a sender's limit and the once-an-hour warnings are per worker.
The app-wide caps are counted in the table, not here (``client_error_report_service``).
"""
from __future__ import annotations

import threading
import time
import uuid

from fastapi import Request

from platform_shared.core.client_error_cap import ClientErrorCap
from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR,
    CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR,
    CLIENT_ERROR_RATE_WINDOW_SECONDS,
    CLIENT_ERROR_USER_MAX_PER_HOUR,
)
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
        self._cap_logged_at: dict[ClientErrorCap, float] = {}
        self._lock = threading.Lock()

    def sender_is_limited(self, user_id: uuid.UUID | None, request: Request) -> bool:
        """True while the sender has used their own limit. Records nothing."""
        if user_id is not None:
            return self.user.retry_after_seconds(str(user_id)) is not None
        return self.anonymous.retry_after_seconds(request) is not None

    def charge_sender(self, user_id: uuid.UUID | None, request: Request) -> None:
        """Count one report against the sender's own limit; raise 429 when it is full."""
        if user_id is not None:
            self.user.check(str(user_id))
        else:
            self.anonymous.check(request)

    def first_time_this_window(self, cap: ClientErrorCap) -> bool:
        """True the first time ``cap`` trips in each rate window, so a flood logs one warning, not one per request."""
        now = time.monotonic()
        with self._lock:
            logged_at = self._cap_logged_at.get(cap)
            if logged_at is not None and now - logged_at < CLIENT_ERROR_RATE_WINDOW_SECONDS:
                return False
            self._cap_logged_at[cap] = now
            return True

    def reset(self) -> None:
        """Forget every sender's attempts and every logged cap. For test-mode helpers."""
        self.user.reset()
        self.anonymous.reset()
        with self._lock:
            self._cap_logged_at.clear()


__all__ = ["ClientErrorLimits"]
