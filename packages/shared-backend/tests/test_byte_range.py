"""``parse_byte_range`` turns a ``Range`` header into the span to serve."""
from __future__ import annotations

import pytest

from platform_shared.core.byte_range import (
    ByteRange,
    parse_byte_range,
    unsatisfied_content_range,
)
from platform_shared.core.byte_range_constants import BYTE_RANGE_MAX_OPEN_CHUNK_BYTES
from platform_shared.core.byte_range_error import ByteRangeError

_SIZE = 1000
_BIG = 10 * BYTE_RANGE_MAX_OPEN_CHUNK_BYTES


@pytest.mark.parametrize(
    ("header", "size", "start", "end"),
    [
        ("bytes=0-99", _SIZE, 0, 99),
        ("bytes=100-199", _SIZE, 100, 199),
        ("bytes=0-0", _SIZE, 0, 0),
        ("bytes=999-999", _SIZE, 999, 999),
        ("BYTES=5-9", _SIZE, 5, 9),
        ("  bytes=5-9  ", _SIZE, 5, 9),
        ("bytes=-100", _SIZE, 900, 999),
        ("bytes=-1", _SIZE, 999, 999),
        ("bytes=-5000", _SIZE, 0, 999),
        ("bytes=500-", _SIZE, 500, 999),
        ("bytes=0-", _BIG, 0, BYTE_RANGE_MAX_OPEN_CHUNK_BYTES - 1),
        ("bytes=100-", _BIG, 100, 100 + BYTE_RANGE_MAX_OPEN_CHUNK_BYTES - 1),
        ("bytes=0-5000", _SIZE, 0, 999),
        ("bytes=0-99999999", _BIG, 0, _BIG - 1),
    ],
    ids=[
        "closed", "closed-middle", "first-byte", "last-byte", "unit-case", "padded",
        "suffix", "suffix-one", "suffix-longer-than-object", "open-to-end",
        "open-capped", "open-capped-from-offset", "end-beyond-size", "closed-not-capped",
    ],
)
def test_valid_ranges(header: str, size: int, start: int, end: int) -> None:
    assert parse_byte_range(header, size) == ByteRange(start=start, end=end, size=size)


@pytest.mark.parametrize(
    ("header", "size"),
    [
        ("bytes=1000-", _SIZE),
        ("bytes=1000-1500", _SIZE),
        ("bytes=5000-", _SIZE),
        ("bytes=50-10", _SIZE),
        ("bytes=-0", _SIZE),
        ("bytes=-", _SIZE),
        ("bytes=", _SIZE),
        ("", _SIZE),
        ("garbage", _SIZE),
        ("items=0-5", _SIZE),
        ("bytes=a-b", _SIZE),
        ("bytes=-5-10", _SIZE),
        ("bytes=0-5,10-15", _SIZE),
        ("bytes=0-5, 10-15", _SIZE),
        ("bytes=0-5,-3", _SIZE),
        ("bytes=0-0", 0),
        ("bytes=0-", 0),
        ("bytes=-5", 0),
    ],
    ids=[
        "start-at-size", "start-at-size-closed", "start-beyond-size", "reversed",
        "zero-suffix", "dash-only", "no-spec", "empty", "garbage", "wrong-unit",
        "non-numeric", "double-dash", "multi-range", "multi-range-spaced",
        "multi-range-suffix", "empty-object-closed", "empty-object-open",
        "empty-object-suffix",
    ],
)
def test_unsatisfiable_or_malformed_ranges_raise(header: str, size: int) -> None:
    with pytest.raises(ByteRangeError):
        parse_byte_range(header, size)


def test_length_is_inclusive() -> None:
    assert parse_byte_range("bytes=0-0", _SIZE).length == 1
    assert parse_byte_range("bytes=10-19", _SIZE).length == 10
    assert parse_byte_range("bytes=-100", _SIZE).length == 100


def test_content_range_strings() -> None:
    assert parse_byte_range("bytes=10-19", _SIZE).content_range == "bytes 10-19/1000"
    assert unsatisfied_content_range(_SIZE) == "bytes */1000"
