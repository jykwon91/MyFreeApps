"""One candidate tried on the member, as the runner posts it."""
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.core.wow_sim_results import (
    SIM_HASH_PATTERN,
    SIM_MAX_CANDIDATE_ID,
    SIM_MAX_CRAFTERS,
    SIM_NAME_MAX_LENGTH,
    SIM_SLUG_MAX_LENGTH,
    SimCandidateKind,
    SimSlot,
)
from app.schemas.wow.sim_results.sim_not_counted import SimNotCounted
from app.schemas.wow.sim_results.sim_outcome import SimOutcome


class SimResultSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slot: SimSlot
    kind: SimCandidateKind
    # The item id or the engine's enchant id.
    candidate_id: int = Field(ge=0, le=SIM_MAX_CANDIDATE_ID)
    name: str = Field(max_length=SIM_NAME_MAX_LENGTH)
    crafters: list[Annotated[str, StringConstraints(max_length=SIM_SLUG_MAX_LENGTH)]] = Field(
        max_length=SIM_MAX_CRAFTERS,
    )
    needs: str | None = Field(max_length=SIM_NAME_MAX_LENGTH)
    cache_key: str = Field(pattern=SIM_HASH_PATTERN)
    not_counted: SimNotCounted
    # None: not simulated again, the stored row with this key stands.
    outcome: SimOutcome | None
