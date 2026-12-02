"""Limits for serving ranged reads."""
from __future__ import annotations

from typing import Final

# The most bytes one open-ended range (``bytes=N-``) is served. Players and
# download managers ask for "from here to the end"; answering with a bounded
# chunk keeps each response small and lets the client ask again for the next.
BYTE_RANGE_MAX_OPEN_CHUNK_BYTES: Final = 2 * 1024 * 1024
