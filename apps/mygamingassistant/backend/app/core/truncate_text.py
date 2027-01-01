"""Cut text to a column's width, marking the cut."""
from __future__ import annotations


def truncate_text(value: str, max_length: int) -> str:
    """``value`` if it fits, else its start plus "…", ``max_length`` characters in all."""
    if len(value) <= max_length:
        return value
    return value[: max_length - 1] + "…"
