"""One correction as the account data export lists it."""
import uuid
from datetime import datetime

from pydantic import BaseModel


class CategoryCorrectionExport(BaseModel):
    id: uuid.UUID
    # Null once the entry itself was deleted.
    entry_id: uuid.UUID | None
    list_id: uuid.UUID
    entry_text: str
    created_at: datetime
