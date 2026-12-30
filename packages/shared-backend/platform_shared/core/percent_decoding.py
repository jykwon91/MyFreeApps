"""Percent-decoding text that may have been encoded more than once."""

from __future__ import annotations

from urllib.parse import unquote


def fully_unquoted(text: str) -> str:
    """``text`` percent-decoded until nothing more decodes: ``jane%2540gmail.com`` is ``jane@gmail.com``.

    Each round that changes the text makes it shorter, so the loop ends.
    """
    while (decoded := unquote(text)) != text:
        text = decoded
    return text
