"""A member whose stored sheet can't be read, so their level and gear are unknown."""
from pydantic import BaseModel


class SimUnavailableMember(BaseModel):
    slug: str
    reason: str
