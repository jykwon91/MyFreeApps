"""What every number for a member leaves out."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.wow_sim_results import SIM_MAX_EFFECTS
from app.schemas.wow.sim_results.sim_ability_gap import SimAbilityGap
from app.schemas.wow.sim_results.sim_effect import SimEffect


class SimBaselineNotCounted(BaseModel):
    model_config = ConfigDict(extra="forbid")

    worn: list[SimEffect] = Field(max_length=SIM_MAX_EFFECTS)
    abilities: list[SimAbilityGap] = Field(max_length=SIM_MAX_EFFECTS)
