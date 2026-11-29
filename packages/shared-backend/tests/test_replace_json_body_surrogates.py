"""``replace_json_body_surrogates``: what JSON allows and UTF-8 can't encode is replaced before the body is parsed."""
from __future__ import annotations

import json
import time
from collections.abc import Callable

import pytest

from platform_shared.core.json_body_constants import JSON_BODY_MAX_BYTES
from platform_shared.core.replace_json_body_surrogates import replace_json_body_surrogates

EMOJI = chr(0x1F600)
FFFD = chr(0xFFFD)


def _parsed(body: bytes) -> object:
    """What FastAPI's parser (``json.loads`` on the bytes) makes of ``body``."""
    return json.loads(body)


@pytest.mark.parametrize("escape", [r"\ud800", r"\uD800", r"\udbff", r"\udc00", r"\uDFFF", r"\uDfFf"])
def test_a_lone_surrogate_escape_becomes_the_replacement_character(escape: str) -> None:
    body = f'{{"a": "x{escape}y"}}'.encode()

    fixed = replace_json_body_surrogates(body)

    assert fixed == rb'{"a": "x\ufffdy"}'
    assert len(fixed) == len(body)


@pytest.mark.parametrize("pair", [r"\ud83d\ude00", r"\uD83D\uDE00", r"\ud83d\uDe00"])
def test_a_high_and_low_escape_pair_is_a_real_character_and_stays(pair: str) -> None:
    body = f'{{"a": "{pair}"}}'.encode()

    assert replace_json_body_surrogates(body) == body
    assert _parsed(body) == {"a": EMOJI}


@pytest.mark.parametrize(
    ("body", "expected"),
    [
        (rb'"\ud83d\ud83d\ude00"', rb'"\ufffd\ud83d\ude00"'),
        (rb'"\ud83d\ude00\ude00"', rb'"\ud83d\ude00\ufffd"'),
        (rb'"\ude00\ud83d"', rb'"\ufffd\ufffd"'),
        (rb'"\ud83d\u0041"', rb'"\ufffd\u0041"'),
        (rb'"\ud83d"', rb'"\ufffd"'),
    ],
)
def test_only_the_unpaired_one_is_replaced(body: bytes, expected: bytes) -> None:
    assert replace_json_body_surrogates(body) == expected


@pytest.mark.parametrize(
    ("body", "expected"),
    [
        # An escape only after an even number of backslashes; before that it is text.
        (rb'"\\ud800"', rb'"\\ud800"'),
        (rb'"\\\\ud800"', rb'"\\\\ud800"'),
        (rb'"\\\ud800"', rb'"\\\ufffd"'),
        (rb'"\\\\\ud800"', rb'"\\\\\ufffd"'),
        (rb'"a\\" "\ud800"', rb'"a\\" "\ufffd"'),
        (rb'"\"\ud800"', rb'"\"\ufffd"'),
        (rb'"\\\\ud83d\ude00"', rb'"\\\\ud83d\ufffd"'),
    ],
)
def test_backslash_parity_decides_whether_it_is_an_escape(body: bytes, expected: bytes) -> None:
    assert replace_json_body_surrogates(body) == expected


def test_literal_text_that_looks_like_an_escape_survives_parsing() -> None:
    body = rb'{"a": "\\ud800"}'

    assert _parsed(replace_json_body_surrogates(body)) == {"a": r"\ud800"}


@pytest.mark.parametrize("raw", [b"\xed\xa0\x80", b"\xed\xaf\xbf", b"\xed\xb0\x80", b"\xed\xbf\xbf"])
def test_a_surrogate_as_cesu_8_bytes_becomes_the_replacement_character(raw: bytes) -> None:
    body = b'{"a": "x' + raw + b'y"}'

    fixed = replace_json_body_surrogates(body)

    assert fixed == f'{{"a": "x{FFFD}y"}}'.encode()
    assert len(fixed) == len(body)


def test_a_cesu_8_pair_is_replaced_too() -> None:
    # json.loads(bytes) decodes it to two lone surrogates, not one emoji.
    body = b'"\xed\xa0\xbd\xed\xb8\x80"'

    assert replace_json_body_surrogates(body) == f'"{FFFD}{FFFD}"'.encode()


def test_the_characters_either_side_of_the_surrogate_range_are_untouched() -> None:
    # U+D7FF (ED 9F BF) and U+E000 (EE 80 80) are real characters on either side of the range.
    body = f'{{"a": "{chr(0xD7FF)}{chr(0xE000)} caf{chr(0xE9)} {EMOJI}"}}'.encode()

    assert replace_json_body_surrogates(body) == body


def test_a_body_with_nothing_to_replace_is_returned_as_it_is() -> None:
    body = rb'{"a": "\u0041\n\\u"}'

    assert replace_json_body_surrogates(body) is body


def test_an_empty_body_is_returned_as_it_is() -> None:
    assert replace_json_body_surrogates(b"") == b""


def test_the_replacement_parses_and_encodes() -> None:
    body = rb'{"k\ud800": ["v\udc00", {"n": "' + b"\xed\xa0\x80" + b'"}]}'

    parsed = _parsed(replace_json_body_surrogates(body))

    assert parsed == {f"k{FFFD}": [f"v{FFFD}", {"n": FFFD}]}
    json.dumps(parsed, ensure_ascii=False).encode("utf-8")


@pytest.mark.parametrize("encoding", ["utf-16", "utf-16-le", "utf-16-be", "utf-32"])
def test_a_body_in_another_json_encoding_is_returned_as_utf_8_when_it_held_one(encoding: str) -> None:
    body = r'{"a": "x\ud800y"}'.encode(encoding)

    assert replace_json_body_surrogates(body) == rb'{"a": "x\ufffdy"}'


@pytest.mark.parametrize("encoding", ["utf-16-le", "utf-16-be"])
def test_a_raw_lone_utf_16_code_unit_is_replaced(encoding: str) -> None:
    body = f'{{"a": "x{chr(0xD800)}y"}}'.encode(encoding, "surrogatepass")

    assert replace_json_body_surrogates(body) == f'{{"a": "x{FFFD}y"}}'.encode()


def test_a_utf_16_body_without_one_is_returned_as_it_came() -> None:
    body = f'{{"a": "caf{chr(0xE9)} {EMOJI}"}}'.encode("utf-16")

    assert replace_json_body_surrogates(body) is body


def test_a_body_that_cannot_be_decoded_is_left_for_the_parser_to_refuse() -> None:
    body = b'\x00\x00\x00{"a": \xff\xff'

    assert replace_json_body_surrogates(body) is body


# -- bodies shaped to be slow, at the largest size the middleware accepts -------------------------------------

BS = chr(92).encode()
CAP = JSON_BODY_MAX_BYTES
# A body is scanned on a worker thread above a few dozen KB, but it must still finish quickly. Bounds are
# generous for slow CI (the scan takes 0.02 to 0.2 s here); a Python call per match took 2.5 s at 30 MB.
SCAN_BUDGET_SECONDS = 2.0

_RAW_REPLACED = b"\xef\xbf\xbd"
_ADVERSARIAL: dict[str, tuple[Callable[[], bytes], Callable[[bytes], bytes]]] = {
    "one lone escape after a run of backslashes": (
        lambda: BS * (CAP - 6) + BS + b"ud800",
        lambda body: body.replace(b"ud800", b"ufffd"),
    ),
    "one lone escape after an even run": (
        lambda: BS * (CAP - 6) + b"ud800",
        lambda body: body,
    ),
    "nothing but lone escapes": (lambda: (BS + b"ud800") * (CAP // 6), lambda body: body.replace(b"ud800", b"ufffd")),
    "nothing but real pairs": (lambda: (BS + b"ud83d" + BS + b"ude00") * (CAP // 12), lambda body: body),
    "nothing but raw CESU-8 bytes": (lambda: b"\xed\xa0\x80" * (CAP // 3), lambda body: body.replace(b"\xed\xa0\x80", _RAW_REPLACED)),
    "an escape prefix that never completes": ((lambda: (BS + b"ud") * (CAP // 3)), lambda body: body),
    "odd backslash runs before a would-be escape": (lambda: (BS * 3 + b"ud83") * (CAP // 6), lambda body: body),
    "a mix": (
        lambda: (b"a" + BS + b"ud800" + BS * 2 + b"ud800\xed\xa0\x80") * (CAP // 20),
        lambda body: body.replace(b"a" + BS + b"ud800", b"a" + BS + b"ufffd").replace(b"\xed\xa0\x80", _RAW_REPLACED),
    ),
}


@pytest.mark.parametrize("shape", list(_ADVERSARIAL))
def test_a_body_built_to_be_slow_is_scanned_quickly_at_the_cap(shape: str) -> None:
    build, expected = _ADVERSARIAL[shape]
    body = build()

    started = time.perf_counter()
    fixed = replace_json_body_surrogates(body)
    elapsed = time.perf_counter() - started

    assert elapsed < SCAN_BUDGET_SECONDS
    assert len(fixed) == len(body)
    assert fixed == expected(body)
