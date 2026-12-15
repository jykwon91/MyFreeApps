"""Everything simulated for one member."""
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic_core import PydanticCustomError

from app.core.wow_sim_results import (
    SIM_DUPLICATE_CANDIDATE,
    SIM_MAX_RESULTS_PER_MEMBER,
    SIM_PRESET_ID_MAX_LENGTH,
    SIM_RESISTANCE_FIGHT_MISSING,
    SimMode,
)
from app.schemas.wow.sim_results.sim_baseline_submission import SimBaselineSubmission
from app.schemas.wow.sim_results.sim_result_submission import SimResultSubmission


class SimPlanSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: SimMode
    preset_id: str = Field(max_length=SIM_PRESET_ID_MAX_LENGTH)
    baseline: SimBaselineSubmission
    # Every candidate the member has now: stored ones not listed are removed.
    results: list[SimResultSubmission] = Field(max_length=SIM_MAX_RESULTS_PER_MEMBER)

    @model_validator(mode="after")
    def _each_resistance_fight_in_the_baseline(self) -> Self:
        if self.baseline.metrics is None:
            return self
        fights = {metrics.fight for metrics in self.baseline.metrics}
        if any(r.focus != "pve" and f"resist_{r.focus}" not in fights for r in self.results):
            raise PydanticCustomError(
                SIM_RESISTANCE_FIGHT_MISSING, "a resistance fight's result needs that fight in the baseline",
            )
        return self

    @model_validator(mode="after")
    def _each_candidate_once(self) -> Self:
        if len({(r.focus, r.slot, r.kind, r.candidate_id) for r in self.results}) != len(self.results):
            raise PydanticCustomError(SIM_DUPLICATE_CANDIDATE, "a candidate is listed twice for one slot and focus")
        return self
