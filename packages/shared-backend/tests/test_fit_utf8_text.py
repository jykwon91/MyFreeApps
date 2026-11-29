"""``fit_utf8_text``: text cut to a UTF-8 byte size, storable in PostgreSQL."""
from __future__ import annotations

import pytest

from platform_shared.core.fit_utf8_text import fit_utf8_text


def test_short_text_is_unchanged() -> None:
    assert fit_utf8_text("hello", 10) == "hello"


def test_ascii_is_cut_at_the_byte_cap() -> None:
    assert fit_utf8_text("abcdef", 4) == "abcd"


@pytest.mark.parametrize(("text", "max_bytes", "expected"), [("éé", 3, "é"), ("字字", 5, "字"), ("😀a", 3, "")])
def test_a_wide_character_is_never_cut_in_half(text: str, max_bytes: int, expected: str) -> None:
    fitted = fit_utf8_text(text, max_bytes)
    assert fitted == expected
    assert len(fitted.encode()) <= max_bytes


def test_a_nul_becomes_the_replacement_character() -> None:
    assert fit_utf8_text("a\x00b", 10) == "a�b"


def test_a_lone_surrogate_becomes_the_replacement_character() -> None:
    fitted = fit_utf8_text("a\ud800b", 10)
    assert fitted == "a\ufffdb"
    fitted.encode("utf-8")
