"""The member as they are, as the runner posts it."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.wow_sim_results import SIM_HASH_PATTERN
from app.schemas.wow.sim_results.sim_baseline_not_counted import SimBaselineNotCounted
from app.schemas.wow.sim_results.sim_fight_metrics import SimFightMetrics


class SimBaselineSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cache_key: str = Field(pattern=SIM_HASH_PATTERN)
    not_counted: SimBaselineNotCounted
    # None: unchanged since the stored row with this key.
    metrics: list[SimFightMetrics] | None = Field(min_length=1, max_length=2)
