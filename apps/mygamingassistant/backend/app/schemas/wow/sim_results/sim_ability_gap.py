"""Something the member's rotation casts that the engine only partly does."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.wow_sim_results import SIM_NAME_MAX_LENGTH, SIM_TEXT_MAX_LENGTH


class SimAbilityGap(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(max_length=SIM_NAME_MAX_LENGTH)
    reason: str = Field(max_length=SIM_TEXT_MAX_LENGTH)
