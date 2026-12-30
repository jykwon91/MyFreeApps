"""``percent_decoding``: text decoded however many times it was encoded."""

from __future__ import annotations

import pytest

from platform_shared.core.percent_decoding import fully_unquoted


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("jane%40gmail.com", "jane@gmail.com"),
        ("jane%2540gmail.com", "jane@gmail.com"),
        ("jane%252540gmail.com", "jane@gmail.com"),
        ("100%", "100%"),
        ("%zz", "%zz"),
        ("plain", "plain"),
    ],
)
def test_text_is_decoded_until_nothing_more_decodes(text: str, expected: str) -> None:
    assert fully_unquoted(text) == expected
