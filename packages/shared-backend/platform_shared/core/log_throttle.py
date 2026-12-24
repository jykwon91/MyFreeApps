"""Log a repeating warning at most once per interval per key, with how many were held back."""
from __future__ import annotations

import logging
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass


@dataclass
class _Logged:
    at: float
    suppressed: int = 0


class LogThrottle:
    """``suppressed_to_report(key)``: None while ``key``'s last line is recent, else the count held back since it.

    An unauthenticated caller can make a route log on every request (a refused
    webhook, a wrong webhook token), and each WARNING goes to Sentry. The first
    line per key is logged at once (count 0), then at most one per
    ``interval_seconds``, carrying the number held back in between.
    """

    def __init__(self, interval_seconds: float, clock: Callable[[], float] = time.monotonic) -> None:
        self._interval = interval_seconds
        self.clock = clock
        self._lock = threading.Lock()
        self._logged: dict[tuple[str, ...], _Logged] = {}

    def suppressed_to_report(self, *key: str) -> int | None:
        now = self.clock()
        with self._lock:
            seen = self._logged.get(key)
            if seen is not None and now - seen.at < self._interval:
                seen.suppressed += 1
                return None
            suppressed = seen.suppressed if seen else 0
            self._logged[key] = _Logged(at=now)
            return suppressed

    def warning(self, logger: logging.Logger, key: str, message: str, *args: object) -> None:
        """``logger.warning(message, *args)`` throttled on ``key``, with "; N more since the last line" appended."""
        suppressed = self.suppressed_to_report(key)
        if suppressed is not None:
            logger.warning(f"{message}; %d more since the last line", *args, suppressed)

    def reset(self) -> None:
        """Forget what was logged, so the next line for every key logs at once. For tests."""
        with self._lock:
            self._logged.clear()
