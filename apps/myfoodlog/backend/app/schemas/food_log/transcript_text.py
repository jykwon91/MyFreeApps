"""The transcript of a spoken review: line breaks and tabs allowed, no other control character, not blank."""
from typing import Annotated

from pydantic import AfterValidator, Field

from app.core.food_log_constants import TRANSCRIPT_MAX_LENGTH
from app.schemas.food_log.control_characters import reject_blank, reject_control_characters_keeping_line_breaks

TranscriptText = Annotated[
    str,
    Field(max_length=TRANSCRIPT_MAX_LENGTH),
    AfterValidator(reject_control_characters_keeping_line_breaks),
    AfterValidator(reject_blank),
]
