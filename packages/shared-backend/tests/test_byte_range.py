"""``parse_byte_range`` turns a ``Range`` header into the span to serve."""
from __future__ import annotations

import pytest

from platform_shared.core.byte_range import (
    parse_byte_range,
    unsatisfied_content_range,
)
from platform_shared.core.byte_range_constants import BYTE_RANGE_MAX_CHUNK_BYTES
from platform_shared.core.byte_range_error import ByteRangeError
from platform_shared.core.byte_range_value import ByteRange

_SIZE = 1000
_CAP = BYTE_RANGE_MAX_CHUNK_BYTES
_BIG = 10 * _CAP
_HUGE_NUMBER = "9" * 5000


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
        ("bytes=-99999999", _BIG, _BIG - _CAP, _BIG - 1),
        ("bytes=500-", _SIZE, 500, 999),
        ("bytes=0-", _BIG, 0, _CAP - 1),
        ("bytes=100-", _BIG, 100, 100 + _CAP - 1),
        ("bytes=0-5000", _SIZE, 0, 999),
        ("bytes=0-99999999", _BIG, 0, _CAP - 1),
        ("bytes=0-99999999", _CAP, 0, _CAP - 1),
        (f"bytes=0-{_CAP - 1}", _BIG, 0, _CAP - 1),
        (f"bytes=100-{3 * _CAP}", _BIG, 100, 100 + _CAP - 1),
    ],
    ids=[
        "closed", "closed-middle", "first-byte", "last-byte", "unit-case", "padded",
        "suffix", "suffix-one", "suffix-longer-than-object", "suffix-capped",
        "open-to-end", "open-capped", "open-capped-from-offset", "end-beyond-size",
        "closed-capped", "closed-object-is-one-chunk", "closed-exactly-one-chunk",
        "closed-capped-from-offset",
    ],
)
def test_valid_ranges(header: str, size: int, start: int, end: int) -> None:
    assert parse_byte_range(header, size) == ByteRange(start=start, end=end, size=size)


@pytest.mark.parametrize(
    ("header", "size", "start", "end"),
    [
        ("bytes=0-0", _SIZE, 0, 0),
        ("bytes=100-199", _SIZE, 100, 199),
        (f"bytes=0-{_CAP}", _BIG, 0, _CAP),
        (f"bytes=100-{3 * _CAP}", _BIG, 100, 3 * _CAP),
        ("bytes=0-99999999", _BIG, 0, _BIG - 1),
        ("bytes=500-5000", _SIZE, 500, 999),
        ("bytes=0-", _BIG, 0, _CAP - 1),
        ("bytes=100-", _BIG, 100, 100 + _CAP - 1),
        ("bytes=500-", _SIZE, 500, 999),
        ("bytes=-99999999", _BIG, _BIG - _CAP, _BIG - 1),
        ("bytes=-100", _SIZE, 900, 999),
    ],
    ids=[
        "first-byte", "closed", "one-byte-over-cap", "several-chunks-from-offset",
        "end-beyond-size", "end-beyond-small-object", "open-capped",
        "open-capped-from-offset", "open-to-end", "suffix-capped", "suffix",
    ],
)
def test_ranges_with_closed_ranges_uncapped(header: str, size: int, start: int, end: int) -> None:
    parsed = parse_byte_range(header, size, cap_closed_ranges=False)
    assert parsed == ByteRange(start=start, end=end, size=size)


@pytest.mark.parametrize(
    "header",
    [
        "bytes=50-10",
        "bytes=-",
        "bytes=",
        "",
        "garbage",
        "items=0-5",
        "bytes=a-b",
        "bytes=-5-10",
        "bytes=0-5,10-15",
        "bytes=0-5, 10-15",
        "bytes=0-5,-3",
        f"bytes={_HUGE_NUMBER}-",
        f"bytes=1-{_HUGE_NUMBER}",
        f"bytes=-{_HUGE_NUMBER}",
        f"bytes={_HUGE_NUMBER}-{_HUGE_NUMBER}",
    ],
    ids=[
        "reversed", "dash-only", "no-spec", "empty", "garbage", "unknown-unit",
        "non-numeric", "double-dash", "multi-range", "multi-range-spaced",
        "multi-range-suffix", "huge-start", "huge-end", "huge-suffix", "huge-both",
    ],
)
@pytest.mark.parametrize("cap_closed_ranges", [True, False])
def test_headers_to_ignore_return_none(header: str, cap_closed_ranges: bool) -> None:
    assert parse_byte_range(header, _SIZE, cap_closed_ranges=cap_closed_ranges) is None


@pytest.mark.parametrize(
    ("header", "size"),
    [
        ("bytes=1000-", _SIZE),
        ("bytes=1000-1500", _SIZE),
        ("bytes=5000-", _SIZE),
        ("bytes=-0", _SIZE),
        ("bytes=0-0", 0),
        ("bytes=0-", 0),
        ("bytes=-5", 0),
    ],
    ids=[
        "start-at-size", "start-at-size-closed", "start-beyond-size", "zero-suffix",
        "empty-object-closed", "empty-object-open", "empty-object-suffix",
    ],
)
@pytest.mark.parametrize("cap_closed_ranges", [True, False])
def test_unsatisfiable_ranges_raise(header: str, size: int, cap_closed_ranges: bool) -> None:
    with pytest.raises(ByteRangeError):
        parse_byte_range(header, size, cap_closed_ranges=cap_closed_ranges)


def test_length_is_inclusive() -> None:
    assert parse_byte_range("bytes=0-0", _SIZE).length == 1  # type: ignore[union-attr]
    assert parse_byte_range("bytes=10-19", _SIZE).length == 10  # type: ignore[union-attr]
    assert parse_byte_range("bytes=-100", _SIZE).length == 100  # type: ignore[union-attr]


def test_content_range_strings() -> None:
    parsed = parse_byte_range("bytes=10-19", _SIZE)
    assert parsed is not None
    assert parsed.content_range == "bytes 10-19/1000"
    assert unsatisfied_content_range(_SIZE) == "bytes */1000"


def test_content_range_of_a_capped_range_reports_the_bytes_actually_served() -> None:
    parsed = parse_byte_range("bytes=0-", _BIG)
    assert parsed is not None
    assert parsed.content_range == f"bytes 0-{_CAP - 1}/{_BIG}"
