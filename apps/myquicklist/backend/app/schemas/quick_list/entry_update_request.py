"""Body of ``PATCH /entries/{id}``: only the fields sent change.

Sending ``list_id`` moves the entry; a move to another list is recorded as a
correction the categorizer learns from. ``consume_tag`` applies only to an entry on
a watch-and-listen list (after any move in the same request); for any other entry it
is ignored and the rest of the request still applies.
"""
import uuid

from pydantic import BaseModel, ConfigDict, Field

from app.core.consume_tag import ConsumeTag
from app.core.quick_list_constants import ENTRY_TEXT_MAX_LENGTH
from app.schemas.quick_list.entry_text import EntryText


class EntryUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    text: EntryText | None = Field(default=None, min_length=1, max_length=ENTRY_TEXT_MAX_LENGTH)
    list_id: uuid.UUID | None = None
    done: bool | None = None
    # Sent as null, clears the tag.
    consume_tag: ConsumeTag | None = None
