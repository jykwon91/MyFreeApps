"""One entry as the API returns it."""
import uuid
from datetime import datetime

from pydantic import BaseModel

from app.core.category_status import CategoryStatus
from app.core.consume_tag import ConsumeTag


class EntryResponse(BaseModel):
    id: uuid.UUID
    list_id: uuid.UUID
    text: str
    client_id: uuid.UUID
    captured_at: datetime
    category_status: CategoryStatus
    confidence: float | None
    # Why the categorizer left it unsorted (an Anthropic error.type or ours), else null.
    category_error: str | None
    # The list an unsure categorizer leaned towards (offered as a one-tap confirm), else null.
    suggested_list_id: uuid.UUID | None
    done: bool
    consume_tag: ConsumeTag | None
    created_at: datetime
    updated_at: datetime
