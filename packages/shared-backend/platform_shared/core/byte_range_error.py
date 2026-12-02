"""The error raised for a ``Range`` header that asks for bytes the object doesn't have."""
from __future__ import annotations


class ByteRangeError(ValueError):
    """The range is well formed but lies outside the object.

    Callers answer it with ``416 Range Not Satisfiable`` and a
    ``Content-Range`` header from ``unsatisfied_content_range``.
    """
