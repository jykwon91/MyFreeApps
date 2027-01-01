"""Body of ``PATCH /visits/{id}``: only the fields sent change; a field sent as null is cleared."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.food_log_constants import VISIT_NOTES_MAX_LENGTH
from app.core.reaction import Reaction
from app.schemas.food_log.aware_datetime import AwareDatetime
from app.schemas.food_log.iana_zone import IanaZone
from app.schemas.food_log.note_text import NoteText


class VisitUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    visited_at: AwareDatetime | None = None
    local_tz: IanaZone | None = None
    left_at: AwareDatetime | None = None
    reaction: Reaction | None = None
    would_return: bool | None = None
    notes: NoteText | None = Field(default=None, max_length=VISIT_NOTES_MAX_LENGTH)
    nudge_dismissed: bool | None = None
