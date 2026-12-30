"""Body of ``POST /entries``: a note jotted on a device."""
import uuid

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from app.core.quick_list_constants import ENTRY_TEXT_MAX_LENGTH
from app.schemas.quick_list.entry_text import EntryText


class EntryCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    text: EntryText = Field(min_length=1, max_length=ENTRY_TEXT_MAX_LENGTH)
    # Made by the device when the note was jotted; sending it again returns the same entry.
    client_id: uuid.UUID
    # The device's clock at capture. Omitted: the time the server receives it.
    captured_at: AwareDatetime | None = None
