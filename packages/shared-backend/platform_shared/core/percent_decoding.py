"""Percent-decoding text that may have been encoded more than once."""

from __future__ import annotations

from urllib.parse import unquote

from platform_shared.core.percent_decoding_constants import PERCENT_DECODE_MAX_ROUNDS


def fully_unquoted(text: str) -> str | None:
    """``text`` percent-decoded until nothing more decodes (``jane%2540gmail.com`` is ``jane@gmail.com``),
    or None when it still decodes after ``PERCENT_DECODE_MAX_ROUNDS`` rounds."""
    for _ in range(PERCENT_DECODE_MAX_ROUNDS):
        decoded = unquote(text)
        if decoded == text:
            return text
        text = decoded
    return text if unquote(text) == text else None
