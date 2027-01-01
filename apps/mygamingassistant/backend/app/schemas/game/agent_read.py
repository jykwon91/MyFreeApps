from __future__ import annotations

import uuid
from typing import Optional

from pydantic import BaseModel


class AgentRead(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    role: Optional[str] = None

    model_config = {"from_attributes": True}
