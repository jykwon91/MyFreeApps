"""Free text (visit notes): line breaks and tabs allowed, no other control character."""
from typing import Annotated

from pydantic import AfterValidator

from app.schemas.food_log.control_characters import reject_control_characters_keeping_line_breaks

NoteText = Annotated[str, AfterValidator(reject_control_characters_keeping_line_breaks)]
