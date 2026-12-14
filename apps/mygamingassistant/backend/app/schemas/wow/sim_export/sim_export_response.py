"""GET /wow/sim-export/members."""
from pydantic import BaseModel

from app.schemas.wow.sim_export.sim_member import SimMember
from app.schemas.wow.sim_export.sim_unavailable_member import SimUnavailableMember


class SimExportResponse(BaseModel):
    members: list[SimMember]
    unavailable: list[SimUnavailableMember]
