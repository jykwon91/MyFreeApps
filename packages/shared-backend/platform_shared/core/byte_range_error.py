"""The error raised for a ``Range`` header that can't be served."""
from __future__ import annotations


class ByteRangeError(ValueError):
    """The ``Range`` header is malformed, asks for several ranges, or lies outside the object.

    Callers answer it with ``416 Range Not Satisfiable`` and a
    ``Content-Range: bytes */<size>`` header.
    """
