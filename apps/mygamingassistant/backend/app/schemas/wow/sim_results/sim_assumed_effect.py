"""An effect on a worn or tried item that the simulator models on an assumption."""
from pydantic import Field

from app.core.wow_sim_results import SIM_NAME_MAX_LENGTH, SIM_TEXT_MAX_LENGTH
from app.schemas.wow.sim_results.sim_effect import SimEffect


class SimAssumedEffect(SimEffect):
    # The simulator's gear effect rule.
    rule: str = Field(max_length=SIM_NAME_MAX_LENGTH)
    # What it takes for granted: a proc rate no source states, a bonus the raid boss doesn't qualify for.
    assumption: str = Field(max_length=SIM_TEXT_MAX_LENGTH)
