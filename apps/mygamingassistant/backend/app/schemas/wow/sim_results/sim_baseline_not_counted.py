"""What every number for a member leaves out, or takes for granted."""
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.core.wow_sim_results import SIM_MAX_EFFECTS, SIM_MAX_UNCOMPARED, SIM_TEXT_MAX_LENGTH
from app.schemas.wow.sim_results.sim_ability_gap import SimAbilityGap
from app.schemas.wow.sim_results.sim_assumed_effect import SimAssumedEffect
from app.schemas.wow.sim_results.sim_effect import SimEffect
from app.schemas.wow.sim_results.sim_uncompared_craft import SimUncomparedCraft


class SimBaselineNotCounted(BaseModel):
    model_config = ConfigDict(extra="forbid")

    worn: list[SimEffect] = Field(max_length=SIM_MAX_EFFECTS)
    abilities: list[SimAbilityGap] = Field(max_length=SIM_MAX_EFFECTS)
    # Worn effects modelled on an assumption. Baselines stored before the simulator modelled any have none.
    assumed: list[SimAssumedEffect] = Field(default_factory=list, max_length=SIM_MAX_EFFECTS)
    # Crafts never tried on the member. Baselines stored before the runner listed them have none.
    crafts: list[SimUncomparedCraft] = Field(default_factory=list, max_length=SIM_MAX_UNCOMPARED)
    # What the member's numbers take for granted that the sheet doesn't say (no talent points spent,
    # so a preset's talents). Baselines stored before any was made have none.
    assumptions: list[Annotated[str, StringConstraints(max_length=SIM_TEXT_MAX_LENGTH)]] = Field(
        default_factory=list,
        max_length=SIM_MAX_EFFECTS,
    )
