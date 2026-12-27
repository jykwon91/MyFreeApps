from __future__ import annotations

import uuid

from pydantic import BaseModel


class ZoneRead(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    polygon_points: list[dict]

    model_config = {"from_attributes": True}
