"""``percent_decoding``: text decoded however many times it was encoded, within a bound."""

from __future__ import annotations

from unittest.mock import patch
from urllib.parse import unquote

import pytest

from platform_shared.core.percent_decoding import fully_unquoted
from platform_shared.core.percent_decoding_constants import PERCENT_DECODE_MAX_ROUNDS


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("jane%40gmail.com", "jane@gmail.com"),
        ("jane%2540gmail.com", "jane@gmail.com"),
        ("jane%252540gmail.com", "jane@gmail.com"),
        ("%" + "25" * (PERCENT_DECODE_MAX_ROUNDS - 1) + "40", "@"),
        ("100%", "100%"),
        ("%zz", "%zz"),
        ("plain", "plain"),
    ],
)
def test_text_is_decoded_until_nothing_more_decodes(text: str, expected: str) -> None:
    assert fully_unquoted(text) == expected


def test_text_still_decoding_after_the_rounds_allowed_is_unreadable() -> None:
    assert fully_unquoted("%" + "25" * 50 + "40") is None


def test_the_work_is_bounded_however_deeply_the_text_is_nested() -> None:
    calls: list[int] = []

    def counting_unquote(text: str) -> str:
        calls.append(len(text))
        return unquote(text)

    with patch("platform_shared.core.percent_decoding.unquote", counting_unquote):
        assert fully_unquoted("%" + "25" * 500_000 + "40") is None
    assert len(calls) <= PERCENT_DECODE_MAX_ROUNDS + 1
