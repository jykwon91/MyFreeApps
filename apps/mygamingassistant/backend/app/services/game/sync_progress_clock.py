"""How long a running sync has gone without a progress point."""
from __future__ import annotations

from collections.abc import Callable


class ProgressClock:
    """Started when the sync starts and marked at each progress point it records."""

    def __init__(self, now: Callable[[], float]) -> None:
        self._now = now
        self._last = now()

    def mark(self) -> None:
        self._last = self._now()

    def quiet_for(self) -> float:
        """Seconds since the sync started or last made progress."""
        return self._now() - self._last
