"""Make model-written text safe to show and store."""
import unicodedata

# Control (Cc), format (Cf: zero-width and bidirectional overrides) and surrogate (Cs) characters.
_DROPPED_CATEGORIES = frozenset({"Cc", "Cf", "Cs"})


def clean_model_text(value: object, max_length: int) -> str | None:
    """``value`` as one line of plain text cut to ``max_length``; None when it isn't text or nothing is left.

    Whitespace of every kind (line breaks included) becomes a single space, so a reply can't carry layout.
    """
    if not isinstance(value, str):
        return None
    # Line breaks and tabs are Cc: turn them into spaces first, so the words either side stay apart.
    spaced = "".join(" " if char in "\n\r\t" else char for char in value)
    kept = "".join(char for char in spaced if unicodedata.category(char) not in _DROPPED_CATEGORIES)
    cleaned = " ".join(kept.split())[:max_length].rstrip()
    return cleaned or None
