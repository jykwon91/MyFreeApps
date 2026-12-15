"""The verdict on one simulated candidate."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.wow_sim_results import SIM_MAX_ITERATIONS, SIM_MAX_METRICS, SimVerdict
from app.schemas.wow.sim_results.sim_metric import SimMetric


class SimOutcome(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # ``trade_off``: one judged number is better and another worse.
    verdict: SimVerdict
    iterations: int = Field(ge=1, le=SIM_MAX_ITERATIONS)
    metrics: list[SimMetric] = Field(min_length=1, max_length=SIM_MAX_METRICS)
