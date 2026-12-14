"""An effect on a worn or tried item that the engine leaves out."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.wow_sim_results import SIM_NAME_MAX_LENGTH, SIM_TEXT_MAX_LENGTH


class SimEffect(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slot: str = Field(max_length=SIM_NAME_MAX_LENGTH)
    # The item's or enchant's name.
    source: str = Field(max_length=SIM_NAME_MAX_LENGTH)
    # "Equip", "Use", "Chance on hit"…
    kind: str = Field(max_length=SIM_NAME_MAX_LENGTH)
    text: str = Field(max_length=SIM_TEXT_MAX_LENGTH)
    reason: str = Field(max_length=SIM_TEXT_MAX_LENGTH)
