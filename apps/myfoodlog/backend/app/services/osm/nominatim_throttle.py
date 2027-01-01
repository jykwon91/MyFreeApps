"""At most one Nominatim request per second per process, as its usage policy requires."""
import asyncio
import time
from collections.abc import Awaitable, Callable

from app.core.food_log_constants import NOMINATIM_MIN_INTERVAL_SECONDS


class NominatimThrottle:
    """Callers queue on a lock; each waits until a full interval has passed since the previous request began.

    ``clock`` and ``sleep`` are parameters so a test drives it without waiting.
    """

    def __init__(
        self,
        interval_seconds: float = NOMINATIM_MIN_INTERVAL_SECONDS,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        self._interval = interval_seconds
        self._clock = clock
        self._sleep = sleep
        self._lock = asyncio.Lock()
        self._last_started: float | None = None

    async def wait_turn(self) -> None:
        async with self._lock:
            if self._last_started is not None:
                remaining = self._interval - (self._clock() - self._last_started)
                if remaining > 0:
                    await self._sleep(remaining)
            self._last_started = self._clock()


nominatim_throttle = NominatimThrottle()
