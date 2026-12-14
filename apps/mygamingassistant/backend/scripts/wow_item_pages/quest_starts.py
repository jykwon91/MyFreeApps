"""How a quest starts when no giver of it stands on the World Map.

An item page lists a quest that rewards the item with its giver's spot on the
map. Some quests have none there: a book that drops in Dire Maul starts it, its
giver stands inside a dungeon or raid, comes out only for a world event, or has
no spawn the map can place. ``quest_start`` says which, from cmangos classic-db
(GPL-3.0), so the page names the way in instead of leaving the quest out.

Row (``START_COLUMNS``): ``kind`` (below), ``name`` (the giver or the item),
``via`` (the mob that drops the item, the quest that gives it, or the event),
``instance`` (dungeon / raid map id), ``area`` (the quest's own zone), and the
``zone`` / ``subzone`` / ``x`` / ``y`` of the mob that drops the item.
"""
from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from typing import Any

from scripts.wow_dungeons.quest_places import only_on
from scripts.wow_dungeons.quests import KIND_ITEM, KIND_NPC, KIND_OBJECT, target_key
from scripts.wow_item_pages.drops import INSTANCE_DUNGEON, INSTANCE_RAID
from scripts.wow_item_pages.finder import ItemSourceFinder
from scripts.wow_item_pages.loot_chances import Row, as_int
from scripts.wow_item_pages.quest_start_facts import QuestStartFacts, StarterPlace
from scripts.wow_world_map.quests import quest_classes, quest_side

START_COLUMNS = ["kind", "name", "via", "instance", "area", "zone", "subzone", "x", "y"]
# Its giver stands inside a dungeon or raid.
START_INSIDE = "inside"
# An item starts it: one that drops inside a dungeon or raid, from an open-world mob, or a quest's reward.
START_ITEM_INSIDE = "itemInside"
START_ITEM_DROP = "itemDrop"
START_ITEM_QUEST = "itemQuest"
# An item starts it, and nothing says where the item comes from.
START_ITEM = "item"
# Its giver only comes out for a world event.
START_EVENT = "event"
# Its giver has no spawn the World Map can place (summoned by a script, or standing where no map zone covers).
START_NPC = "npc"
# Classic names no giver and no item for it.
START_NONE = "none"

# The cmangos tables ``load_quest_start_facts`` reads beyond the item-page finder's.
QUEST_START_TABLES = frozenset({
    "quest_template", "creature_questrelation", "gameobject_questrelation", "creature_template",
    "gameobject_template", "gameobject", "game_event", "game_event_creature", "game_event_gameobject",
})


def start_row(
    kind: str,
    name: str = "",
    via: str = "",
    instance: int | None = None,
    area: str = "",
    zone: int | None = None,
    subzone: str = "",
    x: float | None = None,
    y: float | None = None,
) -> list[Any]:
    """``START_COLUMNS`` order."""
    return [kind, name, via, instance, area, zone, subzone, x, y]


def quest_start(quest: Row, givers: Sequence[tuple[str, int]], starters: Sequence[int], facts: QuestStartFacts) -> list[Any]:
    """How the quest starts, most useful first: a giver inside an instance, an item, an event giver, any giver, nothing."""
    area = facts.areas.get(as_int(quest["ZoneOrSort"]), "")
    named = [(target_key(kind, entry), facts.names[target_key(kind, entry)]) for kind, entry in givers if target_key(kind, entry) in facts.names]
    for key, name in named:
        if key in facts.inside:
            return start_row(START_INSIDE, name, instance=facts.inside[key], area=area)
    for item in starters:
        name = facts.names.get(target_key(KIND_ITEM, item))
        if name is None:
            continue
        place = facts.starter_places.get(item)
        if place is None:
            return start_row(START_ITEM, name, area=area)
        kind, via, instance, zone, subzone, x, y = place
        return start_row(kind, name, via, instance, area, zone, subzone, x, y)
    for key, name in named:
        if key in facts.events:
            return start_row(START_EVENT, name, via=facts.events[key], area=area)
    if named:
        return start_row(START_NPC, named[0][1], area=area)
    return start_row(START_NONE, area=area)


def unplaced_quest_row(quest: Row, has_page: bool, start: list[Any]) -> list[Any] | None:
    """The item pages' quest row (``build.QUEST_COLUMNS``) with no givers and the start; None when no faction may take it."""
    side = quest_side(as_int(quest["RequiredRaces"]))
    if side is None:
        return None
    level, min_level = as_int(quest["QuestLevel"]), as_int(quest["MinLevel"])
    # QuestLevel -1 = "scales with the player": show it at its minimum, as the World Map does.
    shown = level if level > 0 else min_level
    return [as_int(quest["entry"]), str(quest["Title"]), shown, side, [], min_level, quest_classes(as_int(quest["RequiredClasses"])), has_page, start]


def _base_name(event: Row) -> str:
    """cmangos' description without its place, date or phase: "Darkmoon Faire (Mulgore) - June 2020 - …" -> "Darkmoon Faire"."""
    return str(event["description"]).split(" - ")[0].split(" (")[0].strip()


def event_names(events: Iterable[Row], holiday_names: Mapping[int, str]) -> dict[int, str]:
    """Event id -> what a player calls it: the client's holiday name for a holiday and for a phase of one
    ("Fishing Extravaganza Turn-in" belongs to "Fishing Extravaganza"), else cmangos' description, trimmed."""
    rows = list(events)
    holidays = {_base_name(e): holiday_names[as_int(e["holiday"])] for e in rows if as_int(e["holiday"]) in holiday_names}
    out: dict[int, str] = {}
    for e in rows:
        base = _base_name(e)
        own = holiday_names.get(as_int(e["holiday"]))
        parent = max((h for h in holidays if base.startswith(h)), key=len, default=None)
        out[as_int(e["entry"])] = own or (holidays[parent] if parent else base)
    return out


def event_only(spawns: Iterable[Row], event_of: Mapping[int, int]) -> dict[int, int]:
    """Template entry -> the world event its spawns belong to, when every spawn of it is an event's (lowest event id)."""
    events: dict[int, set[int | None]] = defaultdict(set)
    for spawn in spawns:
        events[as_int(spawn["id"])].add(event_of.get(as_int(spawn["guid"])))
    return {entry: min(e for e in on if e is not None) for entry, on in events.items() if None not in on}


def _event_of(rows: Iterable[Row]) -> dict[int, int]:
    """Spawn guid -> the lowest event that brings it out (a negative event takes it away instead)."""
    out: dict[int, int] = {}
    for r in rows:
        event = as_int(r["event"])
        if event > 0:
            out[as_int(r["guid"])] = min(event, out.get(as_int(r["guid"]), event))
    return out


def starter_place(finder: ItemSourceFinder, item: int, quest_titles: Mapping[int, str]) -> StarterPlace | None:
    """Where an item that starts a quest comes from: a quest's reward, a dungeon or raid drop (its mobs' own loot,
    else a pool only that instance's mobs share), an open-world mob."""
    for quest in finder.quests(item):
        if quest in quest_titles:
            return (START_ITEM_QUEST, quest_titles[quest], None, None, "", None, None)
    inside = finder.instance_drop(item)
    if inside:
        return (START_ITEM_INSIDE, "", int(inside["mobs"][0][4]), None, "", None, None)
    instance = finder.sole_instance(item)
    if instance is not None:
        return (START_ITEM_INSIDE, "", instance, None, "", None, None)
    drop = finder.open_world_drop(item)
    mobs: list[list[Any]] = drop["mobs"] if drop else []  # type: ignore[assignment]
    if mobs:
        name, _, _, _, zone, subzone, x, y, _ = mobs[0]
        return (START_ITEM_DROP, str(name), None, int(zone), str(subzone), float(x), float(y))
    return None


def without_unoffered_copies(quests: Mapping[int, list[Any]]) -> dict[int, list[Any]]:
    """Leaves out a quest nobody offers when a quest of the same title is offered (cmangos keeps old copies,
    like a second "Unfinished Gordok Business" next to Captain Kromcrush's)."""
    offered = {row[1] for row in quests.values() if not row[8] or row[8][0] != START_NONE}
    return {q: row for q, row in quests.items() if not (row[8] and row[8][0] == START_NONE and row[1] in offered)}


def _relations(tables: Mapping[str, list[Row]]) -> dict[int, list[tuple[str, int]]]:
    givers: dict[int, list[tuple[str, int]]] = defaultdict(list)
    for table, kind in (("creature_questrelation", KIND_NPC), ("gameobject_questrelation", KIND_OBJECT)):
        for r in sorted(tables[table], key=lambda r: (as_int(r["quest"]), as_int(r["id"]))):
            givers[as_int(r["quest"])].append((kind, as_int(r["id"])))
    return givers


def unplaced_quest_rows(
    tables: Mapping[str, list[Row]],
    finder: ItemSourceFinder,
    instance_types: Mapping[int, int],
    area_names: Mapping[int, str],
    holiday_names: Mapping[int, str],
    quest_ids: set[int],
    page_ids: set[int],
) -> dict[int, list[Any]]:
    """Quest id -> its item-page row with how it starts, for quests no World Map giver offers.

    Every dungeon or raid a row names is added to ``finder.instances``, so the shards carry its name and door.
    """
    quests = {as_int(q["entry"]): q for q in tables["quest_template"]}
    givers = _relations(tables)
    starters: dict[int, list[int]] = defaultdict(list)
    for item in sorted(tables["item_template"], key=lambda r: as_int(r["entry"])):
        if as_int(item["startquest"]) > 0:
            starters[as_int(item["startquest"])].append(as_int(item["entry"]))
    instances = {m for m, kind in instance_types.items() if kind in (INSTANCE_DUNGEON, INSTANCE_RAID)}
    events = event_names(tables["game_event"], holiday_names)
    npc_events = event_only(tables["creature"], _event_of(tables["game_event_creature"]))
    object_events = event_only(tables["gameobject"], _event_of(tables["game_event_gameobject"]))
    titles = {qid: str(q["Title"]) for qid, q in quests.items()}
    wanted = sorted(quest_ids & set(quests))
    facts = QuestStartFacts(
        names={target_key(KIND_NPC, as_int(r["Entry"])): str(r["Name"]) for r in tables["creature_template"]}
        | {target_key(KIND_OBJECT, as_int(r["entry"])): str(r["name"]) for r in tables["gameobject_template"]}
        | {target_key(KIND_ITEM, as_int(r["entry"])): str(r["name"]) for r in tables["item_template"]},
        inside={target_key(KIND_NPC, e): m for e, m in only_on(tables["creature"], instances).items()}
        | {target_key(KIND_OBJECT, e): m for e, m in only_on(tables["gameobject"], instances).items()},
        events={target_key(KIND_NPC, e): events[ev] for e, ev in npc_events.items() if ev in events}
        | {target_key(KIND_OBJECT, e): events[ev] for e, ev in object_events.items() if ev in events},
        starter_places={
            item: place
            for q in wanted
            for item in starters.get(q, [])
            if (place := starter_place(finder, item, titles)) is not None
        },
        areas=area_names,
    )
    out: dict[int, list[Any]] = {}
    for q in wanted:
        start = quest_start(quests[q], givers.get(q, []), starters.get(q, []), facts)
        row = unplaced_quest_row(quests[q], q in page_ids, start)
        if row is None:
            continue
        if start[3] is not None:
            finder.instances.add(int(start[3]))
        out[q] = row
    return out
