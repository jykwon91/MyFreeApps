"""Which mobs to farm for a material, highest drop chance first.

Pure: ``build.py`` supplies the loot chances (``wow_item_pages.loot_chances``,
the server's own rolls) and the cmangos rows; tests feed hand-made ones.

The ranking is by drop chance alone, so only mobs a player can really farm are
ranked. Everything else that drops the material is kept apart with the reason
("kind"), so a missing mob never looks like missing data.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Collection, Iterable, Mapping
from dataclasses import dataclass, replace
from typing import Any

from scripts.wow_food.recipe_sources import MOB_KIND_ELITE, MOB_KIND_FEW, MOB_KIND_RARE, NORMAL_RANK, RARE_RANKS
from scripts.wow_food.skinning_sources import MIN_FARM_SPAWNS
from scripts.wow_gold.farms import CRITTER, MAX_LEVEL_SPAN, REPUTATION_FACTIONS, UNATTACKABLE_FLAGS
from scripts.wow_item_pages.drops import RANK_BOSS
from scripts.wow_item_pages.loot_chances import as_int
from scripts.wow_world_map.factions import ALLIANCE_RACE_TEMPLATES, HORDE_RACE_TEMPLATES, FactionTemplate

Row = Mapping[str, Any]

KIND_FARM = ""
KIND_BOSS = "boss"
# Friendly to a player race: a town's guard or citizen, which only the other side can attack.
KIND_TOWN = "town"
# Killing it costs reputation players need (Timbermaw Hold).
KIND_REPUTATION = "reputation"
# A level range too wide to be a camp of mobs, or a critter: scenery and event extras.
KIND_SCRIPTED = "scripted"
# A respawn this long is a rare in all but name.
KIND_SLOW = "slow"
SLOW_RESPAWN_SECONDS = 30 * 60
OTHER_KINDS = (
    MOB_KIND_ELITE, MOB_KIND_RARE, KIND_BOSS, MOB_KIND_FEW, KIND_SLOW, KIND_TOWN, KIND_REPUTATION, KIND_SCRIPTED,
)
# The top farm row is flagged when it is at least this likely and this many times likelier than anything else.
OUTLIER_MIN_CHANCE = 25.0
OUTLIER_FACTOR = 3.0

# A farmable mob under this chance is noise next to a likelier one.
MIN_LISTED_CHANCE = 1.0
# When no farmable mob reaches it, the likeliest few are listed anyway.
FALLBACK_MOBS = 5
SHOWN_OTHERS = 8
# creature_spawn_entry / spawn_group Type of a creature group (1 = game objects).
CREATURE_GROUP = 0


@dataclass(frozen=True)
class SpawnPoint:
    """A place a creature can spawn. ``share`` is how often it's this creature when several take turns there."""

    row: Row
    share: float = 1.0
    # (spawn group, creature) when the group caps how many of the creature are up at once.
    cap: tuple[int, int] | None = None


def turn_shares(takers: Collection[int], chances: Mapping[int, int]) -> dict[int, float]:
    """How often each creature gets a shared spawn point.

    A ``Chance`` above 0 is that creature's percent; those without one split what's left equally.
    """
    if not takers:
        return {}
    given = {npc: chances[npc] for npc in takers if chances.get(npc, 0) > 0}
    unset = len(takers) - len(given)
    left = max(0, 100 - sum(given.values())) / unset if unset else 0.0
    weights = {npc: float(given.get(npc, left)) for npc in takers}
    total = sum(weights.values())
    return {npc: weight / total if total else 1 / len(weights) for npc, weight in weights.items()}


def spawn_points(
    creatures: Iterable[Row],
    spawn_entries: Iterable[Row],
    groups: Iterable[Row],
    group_spawns: Iterable[Row],
    group_entries: Iterable[Row],
    event_guids: Collection[int],
    maps: Collection[int],
    pool_shares: Mapping[int, float] | None = None,
) -> tuple[dict[int, list[SpawnPoint]], dict[tuple[int, int], int]]:
    """Creature id -> where it can spawn on ``maps``, plus each capped (group, creature)'s cap.

    A ``creature`` row with id 0 is a shared point: ``creature_spawn_entry`` names who takes
    turns there, or else its creature spawn group's ``spawn_group_entry`` does. Event spawns are left out.
    """
    entries_at: dict[int, list[int]] = defaultdict(list)
    for r in spawn_entries:
        entries_at[as_int(r["guid"])].append(as_int(r["entry"]))
    creature_groups = {as_int(r["Id"]) for r in groups if as_int(r["Type"]) == CREATURE_GROUP}
    group_of = {as_int(r["Guid"]): as_int(r["Id"]) for r in group_spawns if as_int(r["Id"]) in creature_groups}
    entries_of: dict[int, list[int]] = defaultdict(list)
    caps: dict[tuple[int, int], int] = {}
    chances: dict[int, dict[int, int]] = defaultdict(dict)
    for r in group_entries:
        group, npc = as_int(r["Id"]), as_int(r["Entry"])
        entries_of[group].append(npc)
        chances[group][npc] = as_int(r.get("Chance"))
        if as_int(r["MaxCount"]) > 0:
            caps[(group, npc)] = as_int(r["MaxCount"])
    out: dict[int, list[SpawnPoint]] = defaultdict(list)
    for s in sorted(creatures, key=lambda r: as_int(r["guid"])):
        guid = as_int(s["guid"])
        if as_int(s["map"]) not in maps or guid in event_guids:
            continue
        pooled = (pool_shares or {}).get(guid, 1.0)
        if as_int(s["id"]):
            out[as_int(s["id"])].append(SpawnPoint(s, pooled))
            continue
        group = group_of.get(guid)
        named = set(entries_at.get(guid, []))
        takers = named or set(entries_of.get(group, []) if group is not None else [])
        shares = turn_shares(takers, {} if named or group is None else chances[group])
        for npc in sorted(takers):
            cap = (group, npc) if group is not None and (group, npc) in caps else None
            out[npc].append(SpawnPoint(s, pooled * shares[npc], cap))
    return out, caps


def pool_spawn_shares(
    creatures: Iterable[Row],
    pool_members: Iterable[Row],
    pool_creature_ids: Iterable[Row],
    pool_templates: Iterable[Row],
) -> dict[int, float]:
    """Spawn guid -> how often it is up, for spawns in a pool that keeps only ``max_limit`` of them up.

    ``pool_creature`` lists a pool's spawns by guid; ``pool_creature_template`` puts every spawn of a creature in one.
    """
    members: dict[int, set[int]] = defaultdict(set)
    for r in pool_members:
        members[as_int(r["pool_entry"])].add(as_int(r["guid"]))
    pool_of_npc = {as_int(r["id"]): as_int(r["pool_entry"]) for r in pool_creature_ids}
    for s in creatures:
        pool = pool_of_npc.get(as_int(s["id"]))
        if pool is not None:
            members[pool].add(as_int(s["guid"]))
    limits = {as_int(r["entry"]): as_int(r["max_limit"]) for r in pool_templates}
    return {
        guid: limits[pool] / len(guids)
        for pool, guids in members.items()
        if 0 < limits.get(pool, 0) < len(guids)
        for guid in guids
    }


def slow_respawn(points: Collection[SpawnPoint]) -> bool:
    """Whether its spawns take, on average, SLOW_RESPAWN_SECONDS or longer to come back."""
    if not points:
        return False
    total = sum(as_int(p.row.get("spawntimesecsmin")) for p in points)
    return total / len(points) >= SLOW_RESPAWN_SECONDS


def expected_spawns(points: Iterable[SpawnPoint], caps: Mapping[tuple[int, int], int]) -> float:
    """About how many of the creature are up at once: its own points, plus its share of the shared ones."""
    total = 0.0
    capped: dict[tuple[int, int], float] = defaultdict(float)
    for point in points:
        if point.cap is None:
            total += point.share
        else:
            capped[point.cap] += point.share
    return total + sum(min(share, caps[key]) for key, share in capped.items())


def _friendly_to_players(template: FactionTemplate, reactions: Mapping[int, FactionTemplate]) -> bool:
    return any(
        reactions[race].faction in template.friends or template.friend_group & reactions[race].faction_group
        for race in ALLIANCE_RACE_TEMPLATES + HORDE_RACE_TEMPLATES
    )


def attackable(npc: Row) -> bool:
    """False for scenery nobody can attack or target."""
    return not as_int(npc["UnitFlags"]) & UNATTACKABLE_FLAGS


def mob_kind(npc: Row, spawns: float, reactions: Mapping[int, FactionTemplate]) -> str:
    """Why the creature is no farm target, or ``KIND_FARM``."""
    rank = as_int(npc["Rank"])
    if rank in RARE_RANKS:
        return MOB_KIND_RARE
    if rank == RANK_BOSS:
        return KIND_BOSS
    if rank != NORMAL_RANK:
        return MOB_KIND_ELITE
    faction = reactions.get(as_int(npc["Faction"]))
    if faction is not None and faction.faction in REPUTATION_FACTIONS:
        return KIND_REPUTATION
    if faction is not None and _friendly_to_players(faction, reactions):
        return KIND_TOWN
    if as_int(npc["CreatureType"]) == CRITTER or as_int(npc["MaxLevel"]) - as_int(npc["MinLevel"]) > MAX_LEVEL_SPAN:
        return KIND_SCRIPTED
    # A vendor, trainer or quest giver (any NpcFlags) isn't a camp of mobs.
    if as_int(npc.get("NpcFlags")):
        return KIND_SCRIPTED
    return MOB_KIND_FEW if spawns < MIN_FARM_SPAWNS else KIND_FARM


@dataclass(frozen=True)
class Candidate:
    """One creature that drops the material, in one zone."""

    npc: int
    name: str
    chance: float
    spawns: float
    kind: str
    zone: int = 0
    min_level: int = 0
    max_level: int = 0


@dataclass(frozen=True)
class Ranked:
    mobs: list[Candidate]
    # Farmable mobs below the ones listed.
    lower: int
    others: list[Candidate]
    other_counts: dict[str, int]
    # The first mob is so far above everything else that the data is suspect.
    outlier: bool


def _best_first(candidate: Candidate) -> tuple[float, float, str, int, int]:
    return (-candidate.chance, -candidate.spawns, candidate.name, candidate.zone, candidate.npc)


def _merged(candidates: Iterable[Candidate]) -> list[Candidate]:
    """One row per name and zone, likeliest first. A mob with several creature ids there adds up its
    spawns, with the chance weighted by how many of each there are."""
    groups: dict[tuple[str, int], list[Candidate]] = defaultdict(list)
    for candidate in candidates:
        groups[(candidate.name, candidate.zone)].append(candidate)
    out: list[Candidate] = []
    for rows in groups.values():
        first = min(rows, key=_best_first)
        spawns = sum(c.spawns for c in rows)
        chance = sum(c.chance * c.spawns for c in rows) / spawns if spawns else first.chance
        out.append(replace(
            first,
            chance=chance,
            spawns=spawns,
            min_level=min(c.min_level for c in rows),
            max_level=max(c.max_level for c in rows),
        ))
    return sorted(out, key=_best_first)


def _one_per_name(candidates: Iterable[Candidate]) -> list[Candidate]:
    seen: set[str] = set()
    out: list[Candidate] = []
    for candidate in sorted(candidates, key=_best_first):
        if candidate.name not in seen:
            seen.add(candidate.name)
            out.append(candidate)
    return out


def rank(candidates: Iterable[Candidate]) -> Ranked:
    """The farmable mobs by drop chance, and separately the likeliest of the rest with a count per kind."""
    everyone = list(candidates)
    farm = _merged(c for c in everyone if c.kind == KIND_FARM)
    listed = [c for c in farm if c.chance >= MIN_LISTED_CHANCE] or farm[:FALLBACK_MOBS]
    farm_names = {c.name for c in farm}
    # A mob farmable under one creature id or in one zone isn't repeated among the rest.
    others = _one_per_name(c for c in everyone if c.kind != KIND_FARM and c.name not in farm_names)
    counts = Counter(c.kind for c in others)
    next_best = max((c.chance for c in [*listed[1:], *others]), default=0.0)
    # With nothing to compare it against, a single source isn't "far above" anything.
    outlier = (
        bool(listed)
        and len(listed) + len(others) > 1
        and listed[0].chance >= OUTLIER_MIN_CHANCE
        and listed[0].chance >= OUTLIER_FACTOR * next_best
    )
    return Ranked(
        mobs=listed,
        lower=len(farm) - len(listed),
        others=others[:SHOWN_OTHERS],
        other_counts={kind: counts[kind] for kind in OTHER_KINDS if counts[kind]},
        outlier=outlier,
    )


def shown_chance(percent: float) -> float:
    """One decimal, two under 1% so a real drop never reads 0%."""
    return round(percent, 1) if percent >= 1 else max(0.01, round(percent, 2))
