"""A roster entry the guild page doesn't list as a member."""
from pydantic import BaseModel


class GuildUnlistedMemberResponse(BaseModel):
    # Straight from Blizzard's roster at roster_updated_at; None for an entry it listed without that value.
    name: str | None
    level: int | None
    rank: int | None
    # Blizzard listed this character more than once; this is a repeat of an entry already counted.
    listed_twice: bool
