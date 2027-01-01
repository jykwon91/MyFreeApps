import uuid
from dataclasses import dataclass


@dataclass(frozen=True)
class FilingSuggestion:
    """How an extracted item would be filed: its category, type, property and activity."""

    category: str
    txn_type: str
    tags: list[str]
    property_id: uuid.UUID | None
    activity_id: uuid.UUID | None
