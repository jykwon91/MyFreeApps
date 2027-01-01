"""How many times text is percent-decoded before it is judged unreadable."""

from __future__ import annotations

from typing import Final

# ``%40`` is one round, ``%2540`` two. Text still decoding after this many rounds was
# encoded on purpose to cost work, and each round is a pass over all of it.
PERCENT_DECODE_MAX_ROUNDS: Final = 8
