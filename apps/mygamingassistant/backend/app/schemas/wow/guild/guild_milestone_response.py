"""A guild milestone someone was first to reach."""
from datetime import date

from pydantic import BaseModel


class GuildMilestoneResponse(BaseModel):
    # "all-dungeons" or "max-<profession>" (``GUILD_MILESTONE_KEYS``).
    key: str
    # The holder's character slug; they may have left the guild since (the page then skips them).
    slug: str
    # The UTC day we first SAW them meet it: we only see a member on the days they're looked up.
    first_seen_day: date
