"""Why a guild roster entry has no member on the page: a closed set, mirrored by the api-client."""
from enum import StrEnum


class GuildUnlistedReason(StrEnum):
    # No live stored character has this Blizzard id (never fetched, 404, or gone).
    NO_PROFILE = "no_profile"
    # A live stored character has this id but its profile doesn't place it in this guild: it may have left,
    # or Blizzard's roster is newer than the profile.
    PROFILE_ELSEWHERE = "profile_elsewhere"
    # Blizzard sent the entry with a character id but no usable rank (missing, or outside 0..GUILD_RANK_MAX), so
    # it can't be placed in the guild even though the character's own profile may name it.
    UNREADABLE_RANK = "unreadable_rank"
    # Blizzard sent the entry without a character id.
    UNREADABLE = "unreadable"
    # Blizzard listed this character id more than once; only its first entry can be a member.
    LISTED_TWICE = "listed_twice"
