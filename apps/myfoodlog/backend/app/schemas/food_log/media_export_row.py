"""A photo as the export lists it: its file names inside the zip (null in the JSON-only export) instead of URLs."""
import uuid
from datetime import datetime

from pydantic import BaseModel


class MediaExportRow(BaseModel):
    id: uuid.UUID
    client_id: uuid.UUID
    visit_id: uuid.UUID
    dish_id: uuid.UUID | None
    content_type: str
    size_bytes: int
    taken_at: datetime | None
    created_at: datetime
    # Paths of the two files inside the export zip; null when the export is the JSON alone.
    file: str | None
    thumb_file: str | None
