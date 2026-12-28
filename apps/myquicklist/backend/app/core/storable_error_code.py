"""Fit a provider's error code into ``entry.category_error``."""
import re

from app.core.categorizer_constants import CATEGORY_ERROR_MAX_LENGTH
from app.core.categorizer_error_code import CategorizerErrorCode

_DISALLOWED = re.compile(r"[^a-z0-9_.\-]")


def storable_error_code(raw: str | None) -> str:
    """Lower-case code characters only, cut to the column; the unknown-failure code when nothing is left."""
    cleaned = _DISALLOWED.sub("", (raw or "").strip().lower())[:CATEGORY_ERROR_MAX_LENGTH]
    if not cleaned:
        return CategorizerErrorCode.UNKNOWN_FAILURE.value
    return cleaned
