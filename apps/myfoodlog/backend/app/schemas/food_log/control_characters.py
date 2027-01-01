"""Validators that refuse text the database or a screen can't hold: control characters.

NUL is the one Postgres refuses in a text column; left to the database it is a 500, which the phone's outbox
retries forever, where a 422 marks the item failed. DEL and the C1 controls (U+0080-U+009F, which include
NEL) have no use in a note, a list name or a description either.
"""
import re
from collections.abc import Callable

# C0 controls other than tab (\x09), newline (\x0a) and carriage return (\x0d), then DEL and C1.
_BUT_LINE_BREAKS_AND_TAB = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]")
_ANY = re.compile(r"[\x00-\x1f\x7f-\x9f]")


def _rejecting(pattern: re.Pattern[str], allowed: str) -> Callable[[str], str]:
    def reject(text: str) -> str:
        found = pattern.search(text)
        if found is not None:
            raise ValueError(f"can't contain the control character U+{ord(found.group()):04X}; {allowed}")
        return text

    return reject


reject_control_characters_keeping_line_breaks = _rejecting(
    _BUT_LINE_BREAKS_AND_TAB, "only newlines, carriage returns and tabs are allowed"
)
reject_every_control_character = _rejecting(_ANY, "a single line of plain text is expected")


def reject_blank(text: str) -> str:
    if not text.strip():
        raise ValueError("can't be blank")
    return text
