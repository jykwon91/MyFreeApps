"""One member's sim results."""
from datetime import datetime

from pydantic import BaseModel

from app.core.wow_sim_results import SimMode
from app.schemas.wow.sim_results.guild_sim_resistance import GuildSimResistance
from app.schemas.wow.sim_results.guild_sim_slot import GuildSimSlot
from app.schemas.wow.sim_results.sim_baseline_not_counted import SimBaselineNotCounted
from app.schemas.wow.sim_results.sim_fight_metrics import SimFightMetrics


class GuildSimMember(BaseModel):
    slug: str
    mode: SimMode
    preset_id: str
    computed_at: datetime
    metrics: list[SimFightMetrics]
    not_counted: SimBaselineNotCounted
    slots: list[GuildSimSlot]
    # Each school's resistance fight the member has results for.
    resistance: list[GuildSimResistance]
