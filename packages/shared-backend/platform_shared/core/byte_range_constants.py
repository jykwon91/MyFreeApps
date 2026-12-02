"""Limits for serving ranged reads."""
from __future__ import annotations

from typing import Final

# The most bytes one ranged response carries, whatever the range asks for.
# Players and download managers ask for "from here to the end" or for huge
# spans; answering with a bounded chunk keeps each response (and the memory
# that holds it) small, and the client asks again for the next chunk.
BYTE_RANGE_MAX_CHUNK_BYTES: Final = 2 * 1024 * 1024

# The longest number a ``Range`` header may carry. 2**63 has 19 digits; a longer
# number is treated as a malformed header instead of being converted.
BYTE_RANGE_MAX_DIGITS: Final = 19
