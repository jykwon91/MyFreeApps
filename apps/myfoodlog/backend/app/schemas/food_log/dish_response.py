"""A dish as the API returns it (and as the export carries it)."""
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DishResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    client_id: uuid.UUID
    visit_id: uuid.UUID
    name: str
    reaction: str | None
    order_again: bool | None
    source: str
    created_at: datetime
    updated_at: datetime
