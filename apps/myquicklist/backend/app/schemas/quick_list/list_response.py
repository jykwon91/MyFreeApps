"""One list as the API returns it."""
import uuid
from datetime import datetime

from pydantic import BaseModel

from app.core.list_kind import ListKind


class ListResponse(BaseModel):
    id: uuid.UUID
    name: str
    kind: ListKind
    description: str
    sort_order: int
    is_system: bool
    created_at: datetime
    updated_at: datetime
