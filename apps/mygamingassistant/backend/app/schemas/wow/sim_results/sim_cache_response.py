"""GET /wow/sim-export/cache."""
from pydantic import BaseModel

from app.schemas.wow.sim_results.sim_cache_member import SimCacheMember


class SimCacheResponse(BaseModel):
    members: list[SimCacheMember]
