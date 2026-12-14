"""A member's best and second best for one slot."""
from pydantic import BaseModel

from app.core.wow_sim_results import SimSlot
from app.schemas.wow.sim_results.guild_sim_option import GuildSimOption


class GuildSimSlot(BaseModel):
    slot: SimSlot
    # How many candidates were simulated for the slot.
    tried: int
    # Best first. Not necessarily upgrades: read each verdict.
    options: list[GuildSimOption]
