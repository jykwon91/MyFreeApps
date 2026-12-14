"""The effects modelled on an assumption that one candidate brings in and takes away."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.wow_sim_results import SIM_MAX_EFFECTS
from app.schemas.wow.sim_results.sim_assumed_effect import SimAssumedEffect


class SimAssumedChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    gained: list[SimAssumedEffect] = Field(max_length=SIM_MAX_EFFECTS)
    lost: list[SimAssumedEffect] = Field(max_length=SIM_MAX_EFFECTS)
