"""Where a photo upload stands: the row is saved (PENDING) until both stored sizes are written (READY)."""
from enum import StrEnum


class MediaStatus(StrEnum):
    PENDING = "pending"
    READY = "ready"
