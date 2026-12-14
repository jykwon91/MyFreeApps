"""What was read from a connections CSV."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ParsedConnections:
    # Column values for ``linkedin_connections``, without the owner or import time.
    rows: list[dict[str, object]]
    skipped: int
