"""A member's results in one school's resistance fight."""
from pydantic import BaseModel

from app.core.wow_sim_results import SimResistSchool
from app.schemas.wow.sim_results.guild_sim_slot import GuildSimSlot


class GuildSimResistance(BaseModel):
    school: SimResistSchool
    # The member's resistance to it from what they wear now.
    worn: int
    # Judged on survival in that fight as well as the role's usual output.
    slots: list[GuildSimSlot]
