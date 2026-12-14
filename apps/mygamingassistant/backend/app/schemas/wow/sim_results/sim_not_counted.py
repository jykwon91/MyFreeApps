"""What one candidate's numbers leave out, or take for granted."""
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.core.wow_sim_results import SIM_MAX_EFFECTS, SIM_TEXT_MAX_LENGTH
from app.schemas.wow.sim_results.sim_assumed_change import SimAssumedChange
from app.schemas.wow.sim_results.sim_effect import SimEffect


class SimNotCounted(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Unmodelled effects of the new item or enchant, and of what it replaces.
    gained: list[SimEffect] = Field(max_length=SIM_MAX_EFFECTS)
    lost: list[SimEffect] = Field(max_length=SIM_MAX_EFFECTS)
    assumptions: list[Annotated[str, StringConstraints(max_length=SIM_TEXT_MAX_LENGTH)]] = Field(
        max_length=SIM_MAX_EFFECTS,
    )
    # Effects modelled on an assumption. Results stored before the simulator modelled any have none.
    assumed: SimAssumedChange = Field(default_factory=lambda: SimAssumedChange(gained=[], lost=[]))
