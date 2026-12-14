"""The member against the candidate on one number, iteration by iteration."""
from pydantic import BaseModel, ConfigDict, FiniteFloat

from app.core.wow_sim_results import SimDirection, SimMeasure


class SimComparison(BaseModel):
    model_config = ConfigDict(extra="forbid")

    measure: SimMeasure
    baseline: FiniteFloat
    candidate: FiniteFloat
    # candidate - baseline, with its 95% confidence bounds.
    delta: FiniteFloat
    delta_low: FiniteFloat
    delta_high: FiniteFloat
    # Share of the baseline, positive when the candidate is better; None when the baseline is 0.
    gain: FiniteFloat | None
    gain_low: FiniteFloat | None
    gain_high: FiniteFloat | None
    outcome: SimDirection
