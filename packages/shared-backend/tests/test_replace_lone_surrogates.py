"""``replace_lone_surrogates``: text a ``str`` can hold but UTF-8 can't encode."""
from __future__ import annotations

from platform_shared.core.replace_lone_surrogates import replace_lone_surrogates


def test_a_lone_surrogate_becomes_the_replacement_character() -> None:
    assert replace_lone_surrogates("a\ud83db\udc00c") == "a\ufffdb\ufffdc"


def test_a_whole_emoji_is_kept() -> None:
    assert replace_lone_surrogates("a\U0001f600b") == "a\U0001f600b"


def test_the_result_encodes_as_utf_8() -> None:
    replace_lone_surrogates("\udfff\ud800").encode("utf-8")
