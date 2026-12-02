"""Parse an HTTP ``Range`` header for serving part of an object through an API.

Pure and dependency-free. Supports the single-range forms of RFC 9110:
``bytes=A-B`` (served as asked, end clamped to the last byte), ``bytes=A-``
(capped at ``BYTE_RANGE_MAX_OPEN_CHUNK_BYTES``) and ``bytes=-N`` (the last N
bytes). Anything else raises ``ByteRangeError``.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from platform_shared.core.byte_range_constants import BYTE_RANGE_MAX_OPEN_CHUNK_BYTES
from platform_shared.core.byte_range_error import ByteRangeError

_RANGE_SPEC = re.compile(r"bytes=([0-9]*)-([0-9]*)", re.ASCII | re.IGNORECASE)


@dataclass(frozen=True, slots=True)
class ByteRange:
    """An inclusive byte span of an object of ``size`` bytes."""

    start: int
    end: int
    size: int

    @property
    def length(self) -> int:
        return self.end - self.start + 1

    @property
    def content_range(self) -> str:
        """The ``Content-Range`` header value for a ``206`` response."""
        return f"bytes {self.start}-{self.end}/{self.size}"


def unsatisfied_content_range(size: int) -> str:
    """The ``Content-Range`` header value for a ``416`` response."""
    return f"bytes */{size}"


def parse_byte_range(header: str, size: int) -> ByteRange:
    """The span ``header`` asks for in an object of ``size`` bytes.

    Raises ``ByteRangeError`` for a malformed header, several ranges, an empty
    object, or a start past the last byte.
    """
    match = _RANGE_SPEC.fullmatch(header.strip())
    if match is None:
        raise ByteRangeError(f"Unsupported Range header: {header!r}")
    first, last = match.groups()
    if size <= 0:
        raise ByteRangeError("Range requested for an empty object")

    if not first:
        if not last:
            raise ByteRangeError(f"Unsupported Range header: {header!r}")
        suffix_length = int(last)
        if suffix_length == 0:
            raise ByteRangeError("Zero-length suffix range")
        return ByteRange(start=max(size - suffix_length, 0), end=size - 1, size=size)

    start = int(first)
    if start >= size:
        raise ByteRangeError(f"Range start {start} is past the end of a {size}-byte object")
    if not last:
        end = min(start + BYTE_RANGE_MAX_OPEN_CHUNK_BYTES - 1, size - 1)
        return ByteRange(start=start, end=end, size=size)
    end = int(last)
    if end < start:
        raise ByteRangeError(f"Range end {end} is before its start {start}")
    return ByteRange(start=start, end=min(end, size - 1), size=size)
