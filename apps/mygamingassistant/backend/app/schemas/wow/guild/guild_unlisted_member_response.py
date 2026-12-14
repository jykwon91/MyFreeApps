"""A roster entry the guild page doesn't list as a member."""
from pydantic import BaseModel

from app.core.wow_guild_unlisted_reason import GuildUnlistedReason


class GuildUnlistedMemberResponse(BaseModel):
    # Straight from Blizzard's roster at roster_updated_at; None for an entry it listed without that value.
    name: str | None
    level: int | None
    rank: int | None
    reason: GuildUnlistedReason
