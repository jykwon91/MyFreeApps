"""GET /wow/guilds/{slug}/sim."""
from pydantic import BaseModel

from app.schemas.wow.sim_results.guild_sim_member import GuildSimMember


class GuildSimResponse(BaseModel):
    members: list[GuildSimMember]
