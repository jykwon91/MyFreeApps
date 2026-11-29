"""Cut text to a size in UTF-8 bytes, so it fits the column (and the disk budget) it is stored in."""
from __future__ import annotations

from platform_shared.core.replace_lone_surrogates import replace_lone_surrogates

_NUL = "\x00"
_REPLACEMENT = "�"


def fit_utf8_text(text: str, max_bytes: int) -> str:
    """``text`` in at most ``max_bytes`` UTF-8 bytes, cut on a character boundary.

    Also makes it storable in PostgreSQL, which refuses a NUL character and a
    lone surrogate (JSON allows both): a NUL becomes U+FFFD and a lone
    surrogate ``?``.
    """
    encoded = replace_lone_surrogates(text.replace(_NUL, _REPLACEMENT)).encode("utf-8")
    return encoded[:max_bytes].decode("utf-8", errors="ignore")


__all__ = ["fit_utf8_text"]
