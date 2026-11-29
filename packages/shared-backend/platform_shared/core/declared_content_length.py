"""The ``Content-Length`` a request declared."""
from __future__ import annotations

from starlette.datastructures import Headers
from starlette.types import Scope


def declared_content_length(scope: Scope) -> int | None:
    """The declared length, or ``None`` when there is no header or it is not a plain number."""
    value = Headers(scope=scope).get("content-length")
    return int(value) if value is not None and value.isdecimal() and value.isascii() else None


__all__ = ["declared_content_length"]
