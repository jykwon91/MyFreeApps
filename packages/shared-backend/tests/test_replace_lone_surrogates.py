"""``replace_lone_surrogates``: text JSON allows but UTF-8 can't encode."""
from __future__ import annotations

from platform_shared.core.replace_lone_surrogates import replace_lone_surrogates, replace_lone_surrogates_in


def test_a_lone_surrogate_becomes_a_question_mark() -> None:
    assert replace_lone_surrogates("a\ud83db") == "a?b"


def test_a_whole_emoji_is_kept() -> None:
    assert replace_lone_surrogates("a😀b") == "a😀b"


def test_every_string_in_parsed_json_is_replaced() -> None:
    parsed = {"m\udc00": ["x\ud800", 1, None], "tags": {"k": "v\ud800"}}
    assert replace_lone_surrogates_in(parsed) == {"m?": ["x?", 1, None], "tags": {"k": "v?"}}


def test_a_tuple_keeps_its_type_and_has_its_strings_replaced() -> None:
    assert replace_lone_surrogates_in(("body", "f\ud800", 0)) == ("body", "f?", 0)
