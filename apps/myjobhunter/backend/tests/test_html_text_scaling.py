"""``html_to_text`` must stay linear on hostile markup.

Each case runs the same pattern at two sizes and compares the times, never a wall-clock
budget: a quadratic pass takes ~16x as long for 4x the input, a linear one ~4x.
"""
import time
from collections.abc import Callable

import pytest

from app.services.text.html_text import html_to_text

_SMALL_REPEATS = 8_000
_SIZE_FACTOR = 4
# Midway between linear (4) and quadratic (16), with room for timer noise.
_MAX_TIME_RATIO = 9
_ATTEMPTS = 5

_HOSTILE_UNITS = {
    "unclosed_script": "<script>",
    "unclosed_style": "<style ",
    "lone_less_than": "<",
    "spaced_less_than": " <",
    "unclosed_tag_names": "<a ",
    "script_opens_with_one_stray_close": "<script></ script >",
    "unclosed_comment": "<!--",
    "closed_comment_with_gt": "<!-- a > b -->",
    "comment_openers_then_close": "<!--<!--<!-->",
    "blank_lines_holding_spaces": "\n \t\n",
    "newline_then_indent_never_blank": "\n   x",
    "long_zero_char_refs": "&#00000000000000000000000x",
    "zero_hex_char_refs": "&#x00000000000000000000",
}


def _best_time(fn: Callable[[], object]) -> float:
    best = float("inf")
    for _ in range(_ATTEMPTS):
        started = time.process_time()
        fn()
        best = min(best, time.process_time() - started)
    return best


@pytest.mark.parametrize("keep_line_breaks", [False, True])
@pytest.mark.parametrize("unit", _HOSTILE_UNITS.values(), ids=_HOSTILE_UNITS.keys())
def test_time_grows_in_proportion_to_input(unit: str, keep_line_breaks: bool) -> None:
    small = unit * _SMALL_REPEATS
    large = unit * (_SMALL_REPEATS * _SIZE_FACTOR)

    small_time = _best_time(lambda: html_to_text(small, keep_line_breaks=keep_line_breaks))
    large_time = _best_time(lambda: html_to_text(large, keep_line_breaks=keep_line_breaks))

    assert large_time / small_time < _MAX_TIME_RATIO
