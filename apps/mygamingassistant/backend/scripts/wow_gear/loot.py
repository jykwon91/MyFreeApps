"""Classic loot (cmangos classic-db): what bosses drop, and what only raids give."""
from __future__ import annotations

from collections import defaultdict
from collections.abc import Callable, Iterable, Mapping
from typing import Any

Row = Mapping[str, Any]

# Classic creature ranks (creature_template.Rank).
RANK_ELITE = 1
RANK_BOSS = 3
# Map.InstanceType in the Forever client.
INSTANCE_DUNGEON = 1
INSTANCE_RAID = 2
CLASSIC_CONTINENTS = frozenset({0, 1})
# A loot reference creatures beyond one dungeon's bosses point at is a shared
# pool (world drops, a level range's BoE greens/blues), not that boss's own
# loot: following those made "Cookie" in the Deadmines drop items Ragefire
# Chasm and Zul'Farrak bosses also drop.
MAX_REFERENCE_DEPTH = 4
MAX_SOURCES_PER_ITEM = 3
# gameobject_template types whose data1 is a gameobject_loot_template entry: chests (herb and
# mining nodes are chests too) and fishing pools.
GAMEOBJECT_LOOT_TYPES = frozenset({3, 25})


def as_int(value: object) -> int:
    try:
        return int(float(str(value or 0)))
    except ValueError:
        return 0


def loot_index(rows: Iterable[Row]) -> dict[int, list[Row]]:
    index: dict[int, list[Row]] = defaultdict(list)
    for row in rows:
        index[as_int(row["entry"])].append(row)
    return index


def _world_drop_pools(creature_loot: Mapping[int, list[Row]], boss_maps: Mapping[int, set[int]]) -> set[int]:
    """References that are shared loot pools rather than a boss's own loot.

    A reference one loot entry uses is that creature's. One several use is still
    boss loot when every user is a boss of the same dungeon (Scholomance's
    bosses share the pool Burial Shawl is in); anything wider is a pool.
    ``boss_maps``: loot entry -> the dungeon maps whose bosses use it, only for
    entries nothing but dungeon bosses uses.
    """
    users: dict[int, set[int]] = defaultdict(set)
    for entry, rows in creature_loot.items():
        for ref in {-as_int(r["mincountOrRef"]) for r in rows if as_int(r["mincountOrRef"]) < 0}:
            users[ref].add(entry)
    return {
        ref for ref, entries in users.items()
        if len(entries) > 1
        and not (all(e in boss_maps for e in entries) and len(set().union(*(boss_maps[e] for e in entries))) == 1)
    }


def _is_dungeon_boss(name: str, rank: int, map_id: int, instance_types: Mapping[int, int], encounters: Mapping[int, set[str]]) -> bool:
    if instance_types.get(map_id) != INSTANCE_DUNGEON:
        return False
    return rank == RANK_BOSS or (rank >= RANK_ELITE and name in encounters.get(map_id, set()))


def dungeon_boss_loot_maps(
    templates: Iterable[Row],
    maps_of: Callable[[Row], set[int]],
    instance_types: Mapping[int, int],
    encounters: Mapping[int, set[str]],
) -> dict[int, set[int]]:
    """Loot entry -> dungeon maps, for the entries only dungeon bosses use."""
    maps: dict[int, set[int]] = defaultdict(set)
    other: set[int] = set()
    for template in templates:
        loot_id = as_int(template.get("LootId"))
        if loot_id <= 0:
            continue
        name, rank = str(template["Name"]), as_int(template.get("Rank"))
        placed = maps_of(template)
        dungeons = {m for m in placed if _is_dungeon_boss(name, rank, m, instance_types, encounters)}
        if dungeons and dungeons == placed:
            maps[loot_id] |= dungeons
        else:
            other.add(loot_id)
    return {entry: found for entry, found in maps.items() if entry not in other}


def loot_items(
    entry: int,
    creature_loot: Mapping[int, list[Row]],
    references: Mapping[int, list[Row]],
    pools: set[int],
) -> set[int]:
    """Every item a creature loot entry can drop, following references (not world-drop pools).

    Rows with a negative chance are quest drops (only on that quest), so they
    don't count as gear the boss drops.
    """
    found: set[int] = set()
    seen: set[int] = set()

    def walk(rows: list[Row], depth: int) -> None:
        for row in rows:
            ref = as_int(row["mincountOrRef"])
            if ref < 0:
                if -ref in pools or -ref in seen or depth >= MAX_REFERENCE_DEPTH:
                    continue
                seen.add(-ref)
                walk(references.get(-ref, []), depth + 1)
            elif float(str(row["ChanceOrQuestChance"] or 0)) >= 0:
                found.add(as_int(row["item"]))

    walk(list(creature_loot.get(entry, [])), 0)
    return found


def table_items(index: Mapping[int, list[Row]], references: Mapping[int, list[Row]], entries: Iterable[int]) -> set[int]:
    """Every item the given loot entries can give, following references; quest drops included."""
    found: set[int] = set()
    seen: set[int] = set()

    def walk(rows: Iterable[Row], depth: int) -> None:
        for row in rows:
            ref = as_int(row["mincountOrRef"])
            if ref >= 0:
                found.add(as_int(row["item"]))
            elif -ref not in seen and depth < MAX_REFERENCE_DEPTH:
                seen.add(-ref)
                walk(references.get(-ref, []), depth + 1)

    for entry in sorted(set(entries)):
        walk(index.get(entry, []), 0)
    return found - {0}


def creature_maps(spawns: Iterable[Row], encounters: Mapping[int, set[str]]) -> Callable[[Row], set[int]]:
    """Where a creature stands: its spawns' maps, else (no fixed spawn, e.g. Nefarian) its encounter's map."""
    maps_of: dict[int, set[int]] = defaultdict(set)
    for spawn in spawns:
        maps_of[as_int(spawn["id"])].add(as_int(spawn["map"]))
    encounter_maps: dict[str, set[int]] = defaultdict(set)
    for map_id, names in encounters.items():
        for name in names:
            encounter_maps[name].add(map_id)
    return lambda template: maps_of.get(as_int(template["Entry"])) or encounter_maps.get(str(template["Name"]), set())


def _raid_like(map_id: int, rank: int, instance_types: Mapping[int, int]) -> bool:
    """A raid, or a world boss (rank "boss" on a continent) — not in Forever yet."""
    return instance_types.get(map_id) == INSTANCE_RAID or (map_id in CLASSIC_CONTINENTS and rank == RANK_BOSS)


def creature_items_by_place(
    templates: Iterable[Row],
    maps_of: Callable[[Row], set[int]],
    creature_loot: Mapping[int, list[Row]],
    references: Mapping[int, list[Row]],
    instance_types: Mapping[int, int],
) -> tuple[set[int], set[int]]:
    """(items raid creatures and world bosses drop, items any other creature drops).

    A creature placed nowhere counts for neither.
    """
    raid_loot: set[int] = set()
    other_loot: set[int] = set()
    for template in templates:
        loot_id = as_int(template.get("LootId"))
        if loot_id <= 0:
            continue
        rank = as_int(template.get("Rank"))
        for map_id in maps_of(template):
            (raid_loot if _raid_like(map_id, rank, instance_types) else other_loot).add(loot_id)
    return (
        table_items(creature_loot, references, raid_loot),
        table_items(creature_loot, references, other_loot),
    )


def raid_gameobject_loot(
    templates: Iterable[Row], spawns: Iterable[Row], instance_types: Mapping[int, int],
) -> set[int]:
    """gameobject_loot_template entries every placed object using them stands in a raid
    (the Bloodvine herbs in Zul'Gurub). An entry no placed object uses isn't one."""
    maps: dict[int, set[int]] = defaultdict(set)
    for spawn in spawns:
        maps[as_int(spawn["id"])].add(as_int(spawn["map"]))
    inside: dict[int, bool] = {}
    for template in templates:
        loot_id = as_int(template.get("data1"))
        placed = maps.get(as_int(template["entry"]))
        if as_int(template.get("type")) not in GAMEOBJECT_LOOT_TYPES or loot_id <= 0 or not placed:
            continue
        raid = all(instance_types.get(m) == INSTANCE_RAID for m in placed)
        inside[loot_id] = inside.get(loot_id, True) and raid
    return {loot_id for loot_id, raid in inside.items() if raid}


def boss_drops(
    templates: Iterable[Row],
    maps_of: Callable[[Row], set[int]],
    creature_loot: Mapping[int, list[Row]],
    references: Mapping[int, list[Row]],
    instance_types: Mapping[int, int],
    encounters: Mapping[int, set[str]],
    gear_ids: set[int],
) -> tuple[dict[int, list[list[Any]]], set[int]]:
    """(item id -> [[boss, dungeon map id], ...], ids raid or world bosses drop that no dungeon boss does).

    A boss is a creature of rank "boss" spawned in an instance or on a
    continent (a world boss), or an elite named by a Forever DungeonEncounter
    of the map it stands on (bosses the client lists by name).
    """
    templates = list(templates)
    pools = _world_drop_pools(creature_loot, dungeon_boss_loot_maps(templates, maps_of, instance_types, encounters))
    dungeon: dict[int, list[list[Any]]] = defaultdict(list)
    raid: set[int] = set()
    for template in sorted(templates, key=lambda t: as_int(t["Entry"])):
        loot_id = as_int(template.get("LootId"))
        if loot_id <= 0:
            continue
        name = str(template["Name"])
        rank = as_int(template.get("Rank"))
        for map_id in sorted(maps_of(template)):
            named = name in encounters.get(map_id, set())
            if _is_dungeon_boss(name, rank, map_id, instance_types, encounters):
                for item_id in loot_items(loot_id, creature_loot, references, pools) & gear_ids:
                    row = [name, map_id]
                    if row not in dungeon[item_id]:
                        dungeon[item_id].append(row)
            elif _raid_like(map_id, rank, instance_types) and (rank == RANK_BOSS or named):
                raid |= loot_items(loot_id, creature_loot, references, pools) & gear_ids
    drops = {i: sorted(rows, key=lambda r: (r[1], r[0]))[:MAX_SOURCES_PER_ITEM] for i, rows in dungeon.items()}
    return drops, raid - set(drops)
