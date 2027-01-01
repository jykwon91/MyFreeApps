"""Body of ``POST /visits``. The visit stores the confirmed place and the times, never the device's position."""
import uuid

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.food_log_constants import VISIT_NOTES_MAX_LENGTH
from app.core.reaction import Reaction
from app.schemas.food_log.aware_datetime import AwareDatetime
from app.schemas.food_log.iana_zone import IanaZone
from app.schemas.food_log.note_text import NoteText


class VisitCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    client_id: uuid.UUID
    # The place's id as the phone knows it; a place merged away since resolves to its survivor.
    place_id: uuid.UUID
    visited_at: AwareDatetime
    local_tz: IanaZone
    left_at: AwareDatetime | None = None
    reaction: Reaction | None = None
    would_return: bool | None = None
    notes: NoteText | None = Field(default=None, max_length=VISIT_NOTES_MAX_LENGTH)

    @model_validator(mode="after")
    def _left_after_arrival(self) -> "VisitCreateRequest":
        if self.left_at is not None and self.left_at < self.visited_at:
            raise ValueError("left_at can't be before visited_at")
        return self
