"""A member's simulated changes for one slot."""
from pydantic import BaseModel

from app.core.wow_sim_results import SimSlot
from app.schemas.wow.sim_results.guild_sim_option import GuildSimOption


class GuildSimSlot(BaseModel):
    slot: SimSlot
    # How many candidates were simulated for the slot.
    tried: int
    # Upgrades, then trade-offs, then enchants judged no upgrade (a small gain on an empty slot), each best first.
    options: list[GuildSimOption]
    # Names of the others whose new item has an effect the sim leaves out.
    uncounted: list[str]
