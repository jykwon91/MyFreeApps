"""What one categorizer attempt decided for an entry."""
import uuid
from dataclasses import dataclass

from app.core.category_status import CategoryStatus
from app.core.consume_tag import ConsumeTag


@dataclass(frozen=True)
class CategorizerOutcome:
    status: CategoryStatus
    # The list to move the entry to; None leaves it on its current list.
    list_id: uuid.UUID | None = None
    confidence: float | None = None
    consume_tag: ConsumeTag | None = None
    error: str | None = None
    # The list it leaned towards when too unsure to move the entry there.
    suggested_list_id: uuid.UUID | None = None
