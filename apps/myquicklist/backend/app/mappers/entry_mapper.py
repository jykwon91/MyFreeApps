"""Entry rows <-> API shapes and insert values."""
import uuid
from datetime import datetime
from typing import Any

from app.core.category_status import CategoryStatus
from app.core.review_sample_entries import REVIEW_SAMPLE_CONFIDENCE
from app.core.review_sample_entry import ReviewSampleEntry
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


def sample_entry_values(
    user_id: uuid.UUID, list_id: uuid.UUID, sample: ReviewSampleEntry, captured_at: datetime,
) -> dict[str, Any]:
    """Insert values for a sample note that is already sorted (no categorizer call is made for it)."""
    return {
        "id": uuid.uuid4(),
        "user_id": user_id,
        "list_id": list_id,
        "text": sample.text,
        "client_id": sample.client_id,
        "captured_at": captured_at,
        "category_status": CategoryStatus.SORTED.value,
        "confidence": REVIEW_SAMPLE_CONFIDENCE,
        "category_attempts": 1,
        "category_attempted_at": captured_at,
        "consume_tag": sample.consume_tag.value if sample.consume_tag else None,
    }
