"""Guild milestones ("firsts"): things every member will eventually reach, won once by whoever gets there first.

A milestone is recorded the first time a stored daily metric row proves a
member met it (``guild_milestone_service``). It is then permanent: the guild
page gives the holder a title, and nobody else can take it. The keys are the
frontend's too (``api-client`` ``guildMilestones.ts``).
"""
from typing import Final

# Every dungeon in ``character_dungeons.json`` that has a boss-kill statistic has its final boss killed.
MILESTONE_ALL_DUNGEONS: Final = "all-dungeons"

GUILD_MILESTONE_KEYS: Final = (MILESTONE_ALL_DUNGEONS,)
GUILD_MILESTONE_KEY_MAX_LENGTH: Final = 32
