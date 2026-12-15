"""The member's own numbers in one fight."""
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator
from pydantic_core import PydanticCustomError

from app.core.wow_sim_results import SIM_MAX_RESISTANCE, SIM_RESISTANCE_MISMATCH, SimFight


class SimFightMetrics(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fight: SimFight
    dps: FiniteFloat
    tps: FiniteFloat
    hps: FiniteFloat
    deaths: FiniteFloat
    damage_taken: FiniteFloat
    # In a resistance fight: the member's worn resistance to its school. None in any other fight.
    resistance: int | None = Field(default=None, ge=0, le=SIM_MAX_RESISTANCE)

    @model_validator(mode="after")
    def _resistance_only_in_a_resistance_fight(self) -> Self:
        if (self.resistance is None) == self.fight.startswith("resist_"):
            raise PydanticCustomError(
                SIM_RESISTANCE_MISMATCH, "resistance is given for a resistance fight, and only for one",
            )
        return self
