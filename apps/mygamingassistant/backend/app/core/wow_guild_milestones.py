"""Guild milestones ("firsts"): things every member will eventually reach, won once by whoever gets there first.

A milestone is recorded the first time a stored daily metric row proves a
member met it (``guild_milestone_service``). It is then permanent: the guild
page gives the holder a title, and nobody else can take it. The keys are the
frontend's too (``api-client`` ``guildMilestones.ts``).
"""
from collections.abc import Mapping
from typing import Final

# Every dungeon in ``character_dungeons.json`` that has a boss-kill statistic has its final boss killed.
MILESTONE_ALL_DUNGEONS: Final = "all-dungeons"

# The most skill a profession can reach in Classic / Forever (its Artisan rank; the rank's cap is 300 too).
PROFESSION_SKILL_CAP: Final = 300

# One "maxed" milestone per profession, by Blizzard's profession id (the client's SkillLine id).
# The key's suffix is the Professions guide's id for it.
MILESTONE_PROFESSION_IDS: Final[Mapping[str, int]] = {
    "max-firstaid": 129,
    "max-blacksmithing": 164,
    "max-leatherworking": 165,
    "max-alchemy": 171,
    "max-herbalism": 182,
    "max-cooking": 185,
    "max-mining": 186,
    "max-tailoring": 197,
    "max-engineering": 202,
    "max-enchanting": 333,
    "max-fishing": 356,
    "max-skinning": 393,
}

GUILD_MILESTONE_KEYS: Final = (MILESTONE_ALL_DUNGEONS, *MILESTONE_PROFESSION_IDS)
GUILD_MILESTONE_KEY_MAX_LENGTH: Final = 32
