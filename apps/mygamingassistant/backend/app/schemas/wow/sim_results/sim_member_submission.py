"""POST /wow/sim-export/results: one member's results."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.wow_sim_results import SIM_HASH_PATTERN, SIM_SLUG_MAX_LENGTH
from app.schemas.wow.sim_results.sim_plan_submission import SimPlanSubmission


class SimMemberSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slug: str = Field(max_length=SIM_SLUG_MAX_LENGTH)
    # The export's hash of the sheet that was simulated.
    sheet_hash: str = Field(pattern=SIM_HASH_PATTERN)
    # None: the member can't be simulated, so nothing stays stored for them.
    plan: SimPlanSubmission | None
