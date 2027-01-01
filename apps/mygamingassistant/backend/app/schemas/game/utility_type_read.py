from __future__ import annotations

import uuid
from typing import Optional

from pydantic import BaseModel

from app.schemas.game.agent_read import AgentRead


class UtilityTypeRead(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    # 'thrown' (STAND/AIM/THROW/LANDING) or 'placed' (STAND/AIM/LANDING — a
    # mounted device never leaves the player's hands, so there is no throw beat).
    # Defaulted rather than required so a client reading an older payload, or a
    # test constructing this by hand, still gets the overwhelmingly common case.
    placement: str = "thrown"
    # Valorant utilities belong to an agent (Sova's recon/shock); CS2 → None.
    # Populated from the eager-loaded utility_type.agent relationship.
    agent: Optional[AgentRead] = None

    model_config = {"from_attributes": True}
