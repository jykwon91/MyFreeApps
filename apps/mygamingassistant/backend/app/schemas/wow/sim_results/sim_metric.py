"""One thing a role is judged on."""
from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

from app.core.wow_sim_results import SimDirection, SimMetricId
from app.schemas.wow.sim_results.sim_comparison import SimComparison


class SimMetric(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: SimMetricId
    outcome: SimDirection
    gain: FiniteFloat | None
    # Survival compares deaths and damage taken; the others one number.
    comparisons: list[SimComparison] = Field(min_length=1, max_length=2)
