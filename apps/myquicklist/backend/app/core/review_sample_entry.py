"""One note on a review account's sample content."""
import uuid
from dataclasses import dataclass

from app.core.consume_tag import ConsumeTag


@dataclass(frozen=True)
class ReviewSampleEntry:
    # Fixed, so seeding twice never adds a second copy (entries are unique per user and client_id).
    client_id: uuid.UUID
    list_name: str
    text: str
    consume_tag: ConsumeTag | None = None
