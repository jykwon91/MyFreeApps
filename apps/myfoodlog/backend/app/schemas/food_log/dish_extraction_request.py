"""The spoken review to read dishes out of. It is read once and never stored."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.food_log_constants import PLACE_NAME_MAX_LENGTH
from app.schemas.food_log.line_text import LineText
from app.schemas.food_log.transcript_text import TranscriptText


class DishExtractionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transcript: TranscriptText
    place_name: LineText | None = Field(default=None, max_length=PLACE_NAME_MAX_LENGTH)
