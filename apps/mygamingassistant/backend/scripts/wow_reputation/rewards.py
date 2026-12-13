"""Reputation rewards: the items a faction's standing unlocks, and how that standing is earned.

Pure functions over table rows, so the build (``rewards_build.py``) and its tests share them.

* The Forever client's ``ItemSparse`` names each item's faction (``MinFactionID``) and
  standing (``MinReputation``). It wins over Classic: an item it shows with no
  reputation is left out, even when Classic asked for one.
* Classic items the Forever client doesn't have at all keep cmangos' requirement
  (``RequiredReputationFaction`` / ``RequiredReputationRank``) and are Classic data.
* Which side may earn a faction comes from the client's ``Faction`` race masks: a side
  that starts Hated (``ReputationBase`` -42000) can't.
"""
from __future__ import annotations

from collections import defaultdict
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from scripts.wow_gear.loot import as_int
from scripts.wow_items.forever_items import BIND_ON_PICKUP, ITEM_FLAG_DEPRECATED
from scripts.wow_items.build import JUNK_NAME, class_list
from scripts.wow_world_map.quests import quest_side

Row = Mapping[str, Any]

REPUTATION_RANKS = ("Hated", "Hostile", "Unfriendly", "Neutral", "Friendly", "Honored", "Revered", "Exalted")

# ChrRaces bits of the original eight races (Human, Dwarf, Night Elf, Gnome / Orc, Undead, Tauren, Troll).
ALLIANCE_RACES = 1 | 4 | 8 | 64
HORDE_RACES = 2 | 16 | 32 | 128
# A race mask entry whose base standing is this low starts Hated: that side can't earn the faction.
HATED_BASE = -42000
FACTION_MASK_ENTRIES = 4

SIDE_ALLIANCE = "alliance"
SIDE_HORDE = "horde"

ITEM_COLUMNS = [
    "id", "name", "quality", "faction", "rank", "itemClass", "itemSubclass", "inventoryType",
    "classes", "side", "buy", "bop", "skillLine", "skill", "teaches",
]
EARN_QUEST_COLUMNS = ["id", "title", "level", "side", "value"]
EARN_KILL_COLUMNS = ["npcId", "name", "levelMin", "levelMax", "value", "maxRank", "side", "zone", "x", "y"]
EARN_INSTANCE_COLUMNS = ["instance", "creatures", "value", "maxRank"]
# How many quests / creatures a faction's "how to earn it" lists (the rest are counted).
SHOWN_EARN_ROWS = 5
# The sides a player can be on (a row's side is one of these or "N", both).
PLAYER_SIDES = ("A", "H")


def _unsigned(value: Any) -> int:
    return as_int(value) & 0xFFFFFFFF


def faction_side(row: Row) -> str | None:
    """``alliance`` / ``horde`` when only that side may earn the faction; None when both may."""
    def can_earn(races: int) -> bool:
        for i in range(FACTION_MASK_ENTRIES):
            if _unsigned(row.get(f"ReputationRaceMasks{i}_0")) & races:
                return as_int(row.get(f"ReputationBase_{i}")) > HATED_BASE
        return True

    alliance, horde = can_earn(ALLIANCE_RACES), can_earn(HORDE_RACES)
    if alliance and not horde:
        return SIDE_ALLIANCE
    if horde and not alliance:
        return SIDE_HORDE
    return None


def race_side(mask: int) -> str | None:
    """The side an item's race mask allows (``alliance`` / ``horde``); None for both (or no mask)."""
    side = quest_side(mask)
    return {"A": SIDE_ALLIANCE, "H": SIDE_HORDE}.get(side or "")


def rank_name(rank: int) -> str:
    return REPUTATION_RANKS[max(0, min(rank, len(REPUTATION_RANKS) - 1))]


def recipe_index(crafting: Mapping[str, Mapping[str, Any]]) -> dict[int, list[Any]]:
    """Recipe item id -> [spell, recipe name, made item id or None] from the generated crafting JSON."""
    out: dict[int, list[Any]] = {}
    for doc in crafting.values():
        for recipe in doc.get("recipes", []):
            item_id = (recipe.get("learn") or {}).get("itemId")
            if item_id and item_id not in out:
                made = recipe.get("creates") or {}
                out[int(item_id)] = [recipe["spell"], recipe["name"], made.get("id")]
    return out


def forever_rewards(
    sparse_rows: Iterable[Row],
    items: Mapping[int, Row],
    faction_ids: set[int],
    recipes: Mapping[int, list[Any]],
) -> list[list[Any]]:
    """One row (``ITEM_COLUMNS``) per Forever item that asks for a standing with one of ``faction_ids``.

    Leaves out items the client flags deprecated and developer or placeholder items (``JUNK_NAME``).
    """
    rows: list[list[Any]] = []
    for sparse in sparse_rows:
        faction = as_int(sparse.get("MinFactionID"))
        if faction not in faction_ids:
            continue
        if as_int(sparse.get("Flags_0")) & ITEM_FLAG_DEPRECATED or JUNK_NAME.search(str(sparse.get("Display_lang") or "")):
            continue
        item_id = as_int(sparse["ID"])
        item = items.get(item_id) or {}
        buy = as_int(sparse.get("BuyPrice"))
        rows.append([
            item_id,
            str(sparse.get("Display_lang") or ""),
            as_int(sparse.get("OverallQualityID")),
            faction,
            rank_name(as_int(sparse.get("MinReputation"))),
            as_int(item.get("ClassID")),
            as_int(item.get("SubclassID")),
            as_int(sparse.get("InventoryType")),
            class_list(sparse),
            race_side(as_int(sparse.get("AllowableRace_0"))),
            buy or None,
            as_int(sparse.get("Bonding")) == BIND_ON_PICKUP,
            as_int(sparse.get("RequiredSkill")) or None,
            as_int(sparse.get("RequiredSkillRank")) or None,
            recipes.get(item_id),
        ])
    return sorted(rows, key=lambda r: r[0])


def classic_rewards(
    item_rows: Iterable[Row],
    forever_ids: set[int],
    recipes: Mapping[int, list[Any]],
) -> list[list[Any]]:
    """Rows for Classic items that ask for a reputation and that the Forever client doesn't have at all."""
    rows: list[list[Any]] = []
    for item in item_rows:
        faction = as_int(item.get("RequiredReputationFaction"))
        item_id = as_int(item["entry"])
        if faction <= 0 or item_id in forever_ids:
            continue
        rows.append([
            item_id,
            str(item["name"]),
            as_int(item.get("Quality")),
            faction,
            rank_name(as_int(item.get("RequiredReputationRank"))),
            as_int(item.get("class")),
            as_int(item.get("subclass")),
            as_int(item.get("InventoryType")),
            class_list(item),
            race_side(as_int(item.get("AllowableRace"))),
            as_int(item.get("BuyPrice")) or None,
            as_int(item.get("bonding")) == BIND_ON_PICKUP,
            as_int(item.get("RequiredSkill")) or None,
            as_int(item.get("RequiredSkillRank")) or None,
            recipes.get(item_id),
        ])
    return sorted(rows, key=lambda r: r[0])


def dropped_reputation(item_rows: Iterable[Row], forever_rep_ids: set[int], forever_ids: set[int]) -> list[int]:
    """Classic reputation items the Forever client has but shows with no reputation needed."""
    return sorted(
        as_int(r["entry"]) for r in item_rows
        if as_int(r.get("RequiredReputationFaction")) > 0
        and as_int(r["entry"]) in forever_ids
        and as_int(r["entry"]) not in forever_rep_ids
    )


def earn_quests(
    quest_rows: Iterable[Row],
    listed: Mapping[int, list[Any]],
    faction_ids: set[int],
) -> dict[int, list[list[Any]]]:
    """Faction id -> [[id, title, level, side, value], ...] for quests the World Map places, most reputation first."""
    out: dict[int, list[list[Any]]] = defaultdict(list)
    for quest in quest_rows:
        quest_id = as_int(quest["entry"])
        if quest_id not in listed:
            continue
        _, title, _, level, side, _ = listed[quest_id]
        for i in range(1, 6):
            faction, value = as_int(quest.get(f"RewRepFaction{i}")), as_int(quest.get(f"RewRepValue{i}"))
            if faction in faction_ids and value > 0:
                out[faction].append([quest_id, title, level, side, value])
    return {f: sorted(rows, key=lambda r: (-r[4], r[2], r[1])) for f, rows in out.items()}


@dataclass(frozen=True)
class KillTarget:
    """A creature whose kill gives reputation: where it stands in the open world, or the instance it's in."""

    name: str
    level_min: int
    level_max: int
    # [zone, x, y] of its most common open-world zone; None inside an instance.
    spot: list[Any] | None
    # Open-world spawns (more = easier to farm); 0 inside an instance.
    spawns: int
    instance: str


@dataclass
class _InstanceKills:
    creatures: int = 0
    value: int = 0
    max_rank: int = 0


def earn_kills(
    onkill_rows: Iterable[Row],
    target_of: Callable[[int], KillTarget | None],
    faction_ids: set[int],
) -> tuple[dict[int, list[list[Any]]], dict[int, list[list[Any]]]]:
    """Faction id -> open-world creatures whose kill gives it (``EARN_KILL_COLUMNS``), and -> instances
    (``EARN_INSTANCE_COLUMNS``) whose creatures give it.

    Creatures with the most open-world spots first (the ones you can farm), then most reputation; instances
    by most reputation. ``TeamDependent`` rows give their first
    faction to Alliance players and the second to Horde. A creature that's never spawned is left out.
    """
    open_world: dict[int, list[tuple[int, list[Any]]]] = defaultdict(list)
    instances: dict[int, dict[str, _InstanceKills]] = defaultdict(lambda: defaultdict(_InstanceKills))
    for row in onkill_rows:
        npc_id = as_int(row["creature_id"])
        target = target_of(npc_id)
        if target is None:
            continue
        team = as_int(row.get("TeamDependent")) == 1
        for slot, team_side in ((1, "A"), (2, "H")):
            faction, value = as_int(row.get(f"RewOnKillRepFaction{slot}")), as_int(row.get(f"RewOnKillRepValue{slot}"))
            if faction not in faction_ids or value <= 0:
                continue
            max_rank = as_int(row.get(f"MaxStanding{slot}"))
            if target.spot is None:
                kills = instances[faction][target.instance]
                kills.creatures += 1
                kills.value = max(kills.value, value)
                kills.max_rank = max(kills.max_rank, max_rank)
                continue
            side = team_side if team else "N"
            open_world[faction].append((target.spawns, [
                npc_id, target.name, target.level_min, target.level_max, value, rank_name(max_rank), side, *target.spot,
            ]))
    kills_out = {
        f: [r for _, r in sorted(rows, key=lambda sr: (-sr[0], -sr[1][4], sr[1][2], sr[1][1]))]
        for f, rows in open_world.items()
    }
    instances_out = {
        f: sorted(
            ([name, k.creatures, k.value, rank_name(k.max_rank)] for name, k in by_name.items()),
            key=lambda r: (-r[2], -r[1], r[0]),
        )
        for f, by_name in instances.items()
    }
    return kills_out, instances_out


def _top_per_side(rows: list[list[Any]], side_at: int) -> tuple[list[list[Any]], dict[str, int]]:
    """The rows in either side's top ``SHOWN_EARN_ROWS`` (in order), and how many rows each side can use."""
    kept: set[int] = set()
    counts: dict[str, int] = {}
    for side in PLAYER_SIDES:
        usable = [i for i, row in enumerate(rows) if row[side_at] in ("N", side)]
        kept.update(usable[:SHOWN_EARN_ROWS])
        counts[side] = len(usable)
    return [row for i, row in enumerate(rows) if i in kept], counts


def earn_summary(
    quests: Mapping[int, list[list[Any]]],
    kills: Mapping[int, list[list[Any]]],
    instances: Mapping[int, list[list[Any]]],
) -> dict[str, dict[str, Any]]:
    """Per faction: each side's top ``SHOWN_EARN_ROWS`` quests and creatures (and how many each side can
    use in all), and every instance."""
    out: dict[str, dict[str, Any]] = {}
    for faction in sorted(set(quests) | set(kills) | set(instances)):
        q, q_count = _top_per_side(quests.get(faction, []), EARN_QUEST_COLUMNS.index("side"))
        k, k_count = _top_per_side(kills.get(faction, []), EARN_KILL_COLUMNS.index("side"))
        out[str(faction)] = {
            "quests": q,
            "questCount": q_count,
            "kills": k,
            "killCount": k_count,
            "instances": instances.get(faction, []),
        }
    return out
