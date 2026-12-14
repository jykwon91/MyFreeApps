"""GET /wow/sim-export/members."""
from pydantic import BaseModel

from app.schemas.wow.sim_export.sim_member import SimMember
from app.schemas.wow.sim_export.sim_unavailable_member import SimUnavailableMember


class SimExportResponse(BaseModel):
    # The guild exported, whose ``/wow/guilds/{slug}/help`` says who knows which recipe.
    guild_slug: str
    members: list[SimMember]
    unavailable: list[SimUnavailableMember]
