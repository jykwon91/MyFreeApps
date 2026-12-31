"""One finished photo of an export: where its two sizes are stored and what they are."""
import uuid
from dataclasses import dataclass


@dataclass(frozen=True)
class ExportPhoto:
    media_id: uuid.UUID
    content_type: str
    storage_key: str
    thumb_key: str
