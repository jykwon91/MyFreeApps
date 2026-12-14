"""The member's own numbers in one fight."""
from pydantic import BaseModel, ConfigDict, FiniteFloat

from app.core.wow_sim_results import SimFight


class SimFightMetrics(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fight: SimFight
    dps: FiniteFloat
    tps: FiniteFloat
    hps: FiniteFloat
    deaths: FiniteFloat
    damage_taken: FiniteFloat
