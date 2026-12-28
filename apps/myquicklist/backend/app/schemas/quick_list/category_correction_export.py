"""One correction as the account data export lists it."""
import uuid
from datetime import datetime

from pydantic import BaseModel


class CategoryCorrectionExport(BaseModel):
    id: uuid.UUID
    entry_id: uuid.UUID
    list_id: uuid.UUID
    entry_text: str
    created_at: datetime
