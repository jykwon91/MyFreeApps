"""A photo as the API returns it: short-lived signed URLs for both sizes, never the storage keys."""
import uuid
from datetime import datetime

from pydantic import BaseModel


class MediaResponse(BaseModel):
    id: uuid.UUID
    client_id: uuid.UUID
    visit_id: uuid.UUID
    dish_id: uuid.UUID | None
    content_type: str
    size_bytes: int
    taken_at: datetime | None
    status: str
    # Null while the photo is pending: nothing is stored yet to sign.
    url: str | None
    thumb_url: str | None
    # When both URLs stop working; fetch the visit's photos again after this.
    expires_at: datetime | None
    created_at: datetime
