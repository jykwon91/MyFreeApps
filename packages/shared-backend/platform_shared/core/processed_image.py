"""The result of cleaning an uploaded image."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ProcessedImage:
    """Cleaned bytes (safe to persist as-is) and the MIME type of those bytes."""

    content: bytes
    content_type: str
