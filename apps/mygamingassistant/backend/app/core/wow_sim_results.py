"""The stored WoW sim results: what the sim runner posts and the guild reads back."""
from __future__ import annotations

from typing import Final, Literal, get_args

# What a member is judged as.
SimMode = Literal["dps", "tank", "healer"]
SimCandidateKind = Literal["item", "enchant"]
# Best first: the order results are ranked in.
SimVerdict = Literal["upgrade", "trade_off", "not_upgrade"]
# The engine's equipment slots.
SimSlot = Literal[
    "head", "neck", "shoulders", "cloak", "chest", "wrists", "gloves", "waist", "legs", "feet",
    "ring1", "ring2", "trinket1", "trinket2", "mainHand", "offHand", "twoHand", "shield", "ranged", "relic",
]
# A school the sim has a resistance fight for (the runner's ``resistFights.json``).
SimResistSchool = Literal["fire", "nature", "frost"]
# What a result is judged for: the role's usual fights, or one school's resistance fight.
SimFocus = Literal["pve", "fire", "nature", "frost"]
SimFight = Literal["target", "tank", "raid", "resist_fire", "resist_nature", "resist_frost"]
SimMetricId = Literal["dps", "survival", "threat", "healing_tank", "healing_raid"]
# The number compared between the member and the candidate.
SimMeasure = Literal["dps", "tps", "hps", "deaths", "damageTaken"]
SimDirection = Literal["better", "worse", "same"]

SIM_MODES: Final = get_args(SimMode)
SIM_CANDIDATE_KINDS: Final = get_args(SimCandidateKind)
SIM_VERDICTS: Final = get_args(SimVerdict)
SIM_SLOTS: Final = get_args(SimSlot)
SIM_FOCUSES: Final = get_args(SimFocus)
SIM_RESIST_SCHOOLS: Final = get_args(SimResistSchool)
SIM_FIGHTS: Final = get_args(SimFight)

# sha256 hex: sheet hashes and cache keys.
SIM_HASH_PATTERN: Final = r"^[0-9a-f]{64}$"

# Bounds on one posted member, far above what a plan holds.
SIM_MAX_RESULTS_PER_MEMBER: Final = 3000
SIM_MAX_CRAFTERS: Final = 1000
SIM_MAX_EFFECTS: Final = 200
# Crafts the simulator can't run, per slot they could go in.
SIM_MAX_UNCOMPARED: Final = 1000
SIM_SLUG_MAX_LENGTH: Final = 60
SIM_NAME_MAX_LENGTH: Final = 200
SIM_PRESET_ID_MAX_LENGTH: Final = 40
SIM_TEXT_MAX_LENGTH: Final = 2000
SIM_MAX_ITERATIONS: Final = 10_000_000
SIM_MAX_CANDIDATE_ID: Final = 2_147_483_647
# Far above any worn resistance.
SIM_MAX_RESISTANCE: Final = 10_000
# A metric per thing a role is judged on: a healer in a resistance fight has three.
SIM_MAX_METRICS: Final = 3

# Why a post is refused (the response's ``detail``).
SIM_GUILD_NOT_FOUND: Final = "guild_not_found"
SIM_MEMBER_NOT_FOUND: Final = "member_not_found"
SIM_STALE_SHEET: Final = "stale_sheet"
SIM_UNKNOWN_CACHE_KEY: Final = "unknown_cache_key"

# A 422's error types for the rules across fields, so the runner's log (which holds only where and
# what, never what was sent) says which one refused a post.
SIM_DUPLICATE_CANDIDATE: Final = "duplicate_candidate"
SIM_DUPLICATE_FIGHT: Final = "duplicate_fight"
SIM_RESISTANCE_FIGHT_MISSING: Final = "resistance_fight_missing"
SIM_RESISTANCE_MISMATCH: Final = "resistance_mismatch"
