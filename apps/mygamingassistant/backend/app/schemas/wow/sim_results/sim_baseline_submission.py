"""The member as they are, as the runner posts it."""
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic_core import PydanticCustomError

from app.core.wow_sim_results import SIM_DUPLICATE_FIGHT, SIM_FIGHTS, SIM_HASH_PATTERN
from app.schemas.wow.sim_results.sim_baseline_not_counted import SimBaselineNotCounted
from app.schemas.wow.sim_results.sim_fight_metrics import SimFightMetrics


class SimBaselineSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cache_key: str = Field(pattern=SIM_HASH_PATTERN)
    not_counted: SimBaselineNotCounted
    # None: unchanged since the stored row with this key.
    # A healer's two fights or the target, and each resistance fight.
    metrics: list[SimFightMetrics] | None = Field(min_length=1, max_length=len(SIM_FIGHTS))

    @model_validator(mode="after")
    def _each_fight_once(self) -> Self:
        if self.metrics is not None and len({fight.fight for fight in self.metrics}) != len(self.metrics):
            raise PydanticCustomError(SIM_DUPLICATE_FIGHT, "a fight is listed twice")
        return self
