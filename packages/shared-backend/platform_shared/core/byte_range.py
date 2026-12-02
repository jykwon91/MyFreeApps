"""Parse an HTTP ``Range`` header for serving part of an object through an API.

Pure and dependency-free, and follows RFC 9110: a server may ignore a ``Range``
header it doesn't understand and send the whole object with ``200``.

``parse_byte_range`` returns ``None`` for that case: an unknown unit, a
malformed header, a reversed range, a number too long to be a size, or several
ranges. It raises ``ByteRangeError`` only for a single well-formed range the
object can't satisfy (answer ``416`` with ``unsatisfied_content_range``).

Supported forms, each served as at most ``BYTE_RANGE_MAX_CHUNK_BYTES``, so a
``206`` may carry fewer bytes than asked (its ``Content-Range`` says exactly
which):

- ``bytes=A-B``: the span A to B, the end clamped to the last byte.
- ``bytes=A-``: from A towards the end.
- ``bytes=-N``: the last N bytes (all of them when N is larger than the object).
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from platform_shared.core.byte_range_constants import (
    BYTE_RANGE_MAX_CHUNK_BYTES,
    BYTE_RANGE_MAX_DIGITS,
)
from platform_shared.core.byte_range_error import ByteRangeError

_RANGE_SPEC = re.compile(
    rf"bytes=([0-9]{{0,{BYTE_RANGE_MAX_DIGITS}}})-([0-9]{{0,{BYTE_RANGE_MAX_DIGITS}}})",
    re.ASCII | re.IGNORECASE,
)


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


def parse_byte_range(header: str, size: int) -> ByteRange | None:
    """The span ``header`` asks for in an object of ``size`` bytes.

    ``None`` means ignore the header and send the whole object. Raises
    ``ByteRangeError`` when the range is well formed but unsatisfiable: the
    object is empty, the start is at or past the end, or the suffix is zero.
    """
    match = _RANGE_SPEC.fullmatch(header.strip())
    if match is None:
        return None
    first, last = match.groups()

    if not first:
        if not last:
            return None
        suffix_length = int(last)
        if suffix_length == 0 or size <= 0:
            raise ByteRangeError("Unsatisfiable suffix range")
        length = min(suffix_length, size, BYTE_RANGE_MAX_CHUNK_BYTES)
        return ByteRange(start=size - length, end=size - 1, size=size)

    start = int(first)
    end = int(last) if last else None
    if end is not None and end < start:
        return None
    if start >= size:
        raise ByteRangeError(f"Range start {start} is past the end of a {size}-byte object")
    last_byte = min(start + BYTE_RANGE_MAX_CHUNK_BYTES - 1, size - 1)
    return ByteRange(start=start, end=last_byte if end is None else min(end, last_byte), size=size)
