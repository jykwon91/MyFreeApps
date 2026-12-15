"""One candidate tried on the member, as the runner posts it."""
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pydantic_core import PydanticCustomError

from app.core.wow_sim_results import (
    SIM_HASH_PATTERN,
    SIM_MAX_CANDIDATE_ID,
    SIM_MAX_CRAFTERS,
    SIM_MAX_RESISTANCE,
    SIM_NAME_MAX_LENGTH,
    SIM_RESISTANCE_MISMATCH,
    SIM_SLUG_MAX_LENGTH,
    SimCandidateKind,
    SimFocus,
    SimSlot,
)
from app.schemas.wow.sim_results.sim_not_counted import SimNotCounted
from app.schemas.wow.sim_results.sim_outcome import SimOutcome


class SimResultSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    focus: SimFocus
    slot: SimSlot
    kind: SimCandidateKind
    # The item id, or the enchanting recipe's spell id: two recipes can put on the same enchant.
    candidate_id: int = Field(ge=0, le=SIM_MAX_CANDIDATE_ID)
    name: str = Field(max_length=SIM_NAME_MAX_LENGTH)
    crafters: list[Annotated[str, StringConstraints(max_length=SIM_SLUG_MAX_LENGTH)]] = Field(
        max_length=SIM_MAX_CRAFTERS,
    )
    needs: str | None = Field(max_length=SIM_NAME_MAX_LENGTH)
    cache_key: str = Field(pattern=SIM_HASH_PATTERN)
    not_counted: SimNotCounted
    # In a resistance fight: the member's resistance to its school with the change made; else None.
    resistance: int | None = Field(ge=0, le=SIM_MAX_RESISTANCE)
    # None: not simulated again, the stored row with this key stands.
    outcome: SimOutcome | None

    @model_validator(mode="after")
    def _resistance_only_in_a_resistance_fight(self) -> Self:
        if (self.resistance is None) != (self.focus == "pve"):
            raise PydanticCustomError(
                SIM_RESISTANCE_MISMATCH, "resistance is given for a resistance fight's result, and only for one",
            )
        return self
