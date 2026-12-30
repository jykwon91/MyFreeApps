"""The text of a note, as the create and edit bodies accept it."""
import re
from typing import Annotated

from pydantic import AfterValidator

# C0 controls other than tab (\x09), newline (\x0a) and carriage return (\x0d). Includes NUL, which
# Postgres refuses in a text column: left to the database it would be a 500, which the phone's outbox
# retries forever, where a 422 marks the note failed.
_DISALLOWED_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


def _reject_control_characters(text: str) -> str:
    found = _DISALLOWED_CONTROL.search(text)
    if found is not None:
        raise ValueError(
            f"text can't contain the control character U+{ord(found.group()):04X}; "
            "only newlines, carriage returns and tabs are allowed"
        )
    return text


EntryText = Annotated[str, AfterValidator(_reject_control_characters)]
