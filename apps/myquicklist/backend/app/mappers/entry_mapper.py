"""Entry rows <-> API shapes and insert values."""
import uuid
from datetime import datetime
from typing import Any

from app.core.category_status import CategoryStatus
from app.models.quick_list.entry import Entry
from app.schemas.quick_list.entry_create_request import EntryCreateRequest
from app.schemas.quick_list.entry_response import EntryResponse


def to_response(row: Entry) -> EntryResponse:
    return EntryResponse.model_validate(row, from_attributes=True)


def new_entry_values(
    user_id: uuid.UUID, list_id: uuid.UUID, request: EntryCreateRequest, captured_at: datetime,
) -> dict[str, Any]:
    return {
        "id": uuid.uuid4(),
        "user_id": user_id,
        "list_id": list_id,
        "text": request.text,
        "client_id": request.client_id,
        "captured_at": captured_at,
        "category_status": CategoryStatus.PENDING.value,
    }
