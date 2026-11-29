"""The in-process state of one app's ``POST /errors``: each sender's limit, and when a cap was last logged.

Each app makes one in ``app/api/client_errors.py`` and hands it to
``build_client_errors_router``; test helpers call ``reset``. The app-wide caps
are counted in the table, not here (``client_error_report_service``).
"""
from __future__ import annotations

import threading
import time

from platform_shared.core.client_error_cap import ClientErrorCap
from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR,
    CLIENT_ERROR_RATE_WINDOW_SECONDS,
    CLIENT_ERROR_USER_MAX_PER_HOUR,
)
from platform_shared.core.rate_limit import RateLimiter


class ClientErrorLimits:
    def __init__(self) -> None:
        self.user = RateLimiter(CLIENT_ERROR_USER_MAX_PER_HOUR, CLIENT_ERROR_RATE_WINDOW_SECONDS)
        self.anonymous = RateLimiter(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR, CLIENT_ERROR_RATE_WINDOW_SECONDS)
        self._cap_logged_at: dict[ClientErrorCap, float] = {}
        self._lock = threading.Lock()

    def first_refusal_this_window(self, cap: ClientErrorCap) -> bool:
        """True once per rate window per cap, so a flood logs one warning, not one per request."""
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
