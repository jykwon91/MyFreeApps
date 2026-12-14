"""Something the guild can make for one of a member's slots that the simulator can't run."""
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.core.wow_sim_results import (
    SIM_MAX_CANDIDATE_ID,
    SIM_MAX_CRAFTERS,
    SIM_NAME_MAX_LENGTH,
    SIM_SLUG_MAX_LENGTH,
    SimCandidateKind,
    SimSlot,
)


class SimUncomparedCraft(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slot: SimSlot
    kind: SimCandidateKind
    name: str = Field(max_length=SIM_NAME_MAX_LENGTH)
    # The item's id; None for an enchant, which its recipe's name identifies.
    item: int | None = Field(ge=0, le=SIM_MAX_CANDIDATE_ID)
    crafters: list[Annotated[str, StringConstraints(max_length=SIM_SLUG_MAX_LENGTH)]] = Field(
        max_length=SIM_MAX_CRAFTERS,
    )
