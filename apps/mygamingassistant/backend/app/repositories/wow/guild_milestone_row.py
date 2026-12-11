"""One claimed guild milestone, as ``guild_milestone_repo.for_guild`` reads it."""
from __future__ import annotations

from datetime import date
from typing import NamedTuple


class GuildMilestoneRow(NamedTuple):
    milestone_key: str
    # The holder's current slug (a rename moves it).
    slug: str
    first_seen_day: date
