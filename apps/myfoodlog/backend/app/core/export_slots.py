"""A per-process limit on concurrent zip exports.

Each running export holds storage threads (the pool is shared with photo uploads and deletes), so only
``EXPORT_MAX_CONCURRENT`` run at once in a process; the route answers the others 429 with Retry-After.
"""
from app.core.food_log_constants import EXPORT_MAX_CONCURRENT


class ExportSlot:
    """One running export's claim on the limit; ``release`` may be called any number of times."""

    def __init__(self, slots: "ExportSlots") -> None:
        self._slots: ExportSlots | None = slots

    def release(self) -> None:
        if self._slots is not None:
            self._slots.free += 1
            self._slots = None


class ExportSlots:
    def __init__(self, limit: int) -> None:
        self.free = limit

    def try_acquire(self) -> ExportSlot | None:
        if self.free <= 0:
            return None
        self.free -= 1
        return ExportSlot(self)


export_slots = ExportSlots(EXPORT_MAX_CONCURRENT)
