"""How a quest with no World Map giver starts, for the item pages (``scripts/wow_item_pages/quest_starts.py``)."""
from __future__ import annotations

from typing import Any, cast

from scripts.wow_item_pages.finder import ItemSourceFinder
from scripts.wow_item_pages.quest_start_facts import QuestStartFacts, StarterPlace
from scripts.wow_item_pages.quest_starts import (
    START_EVENT,
    START_INSIDE,
    START_ITEM,
    START_ITEM_DROP,
    START_ITEM_INSIDE,
    START_ITEM_QUEST,
    START_NONE,
    START_NPC,
    event_names,
    event_only,
    quest_start,
    start_row,
    starter_place,
    unplaced_quest_row,
    without_unoffered_copies,
)

DIRE_MAUL = 429
SCARLET_MONASTERY = 189


def _quest(**overrides: Any) -> dict[str, Any]:
    row = {"entry": 7502, "Title": "Harnessing Shadows", "QuestLevel": 60, "MinLevel": 54, "RequiredRaces": 0, "RequiredClasses": 256, "ZoneOrSort": 2557}
    return {**row, **overrides}


def _facts(
    inside: dict[str, int] | None = None,
    events: dict[str, str] | None = None,
    starter_places: dict[int, StarterPlace] | None = None,
) -> QuestStartFacts:
    return QuestStartFacts(
        names={"npc:3981": "Vorrel Sengutz", "npc:14828": "Gelvas Grimegate", "npc:7750": "Corporal Thund Splithoof", "item:18360": "Harnessing Shadows"},
        inside=inside or {},
        events=events or {},
        starter_places=starter_places or {},
        areas={2557: "Dire Maul"},
    )


def test_a_giver_inside_a_dungeon_names_the_dungeon() -> None:
    start = quest_start(_quest(), [("npc", 3981)], [], _facts(inside={"npc:3981": SCARLET_MONASTERY}))
    assert start == start_row(START_INSIDE, "Vorrel Sengutz", instance=SCARLET_MONASTERY, area="Dire Maul")


def test_an_item_that_drops_inside_a_dungeon_starts_it() -> None:
    place: StarterPlace = (START_ITEM_INSIDE, "", DIRE_MAUL, None, "", None, None)
    start = quest_start(_quest(), [], [18360], _facts(starter_places={18360: place}))
    assert start == start_row(START_ITEM_INSIDE, "Harnessing Shadows", instance=DIRE_MAUL, area="Dire Maul")


def test_an_item_an_open_world_mob_drops_carries_the_mob_and_its_spot() -> None:
    place: StarterPlace = (START_ITEM_DROP, "Ghost Howl", None, 1412, "Red Rocks", 61.0, 22.0)
    start = quest_start(_quest(), [], [18360], _facts(starter_places={18360: place}))
    assert start == ["itemDrop", "Harnessing Shadows", "Ghost Howl", None, "Dire Maul", 1412, "Red Rocks", 61.0, 22.0]


def test_an_item_a_quest_gives_names_that_quest() -> None:
    place: StarterPlace = (START_ITEM_QUEST, "Thunderaan the Windseeker", None, None, "", None, None)
    assert quest_start(_quest(), [], [18360], _facts(starter_places={18360: place}))[:3] == [START_ITEM_QUEST, "Harnessing Shadows", "Thunderaan the Windseeker"]


def test_an_item_nothing_says_where_to_get_still_names_the_item() -> None:
    assert quest_start(_quest(), [], [18360], _facts()) == start_row(START_ITEM, "Harnessing Shadows", area="Dire Maul")


def test_a_giver_who_only_comes_out_for_an_event_names_the_event() -> None:
    start = quest_start(_quest(ZoneOrSort=0), [("npc", 14828)], [], _facts(events={"npc:14828": "Darkmoon Faire"}))
    assert start == start_row(START_EVENT, "Gelvas Grimegate", via="Darkmoon Faire")


def test_a_giver_the_map_cannot_place_is_still_named_with_the_quest_zone() -> None:
    assert quest_start(_quest(), [("npc", 7750)], [], _facts()) == start_row(START_NPC, "Corporal Thund Splithoof", area="Dire Maul")


def test_no_giver_and_no_item_says_so_with_the_quest_zone() -> None:
    assert quest_start(_quest(), [], [], _facts()) == start_row(START_NONE, area="Dire Maul")


def test_a_giver_inside_wins_over_an_item_and_an_item_over_an_event() -> None:
    place: StarterPlace = (START_ITEM_INSIDE, "", DIRE_MAUL, None, "", None, None)
    facts = _facts(inside={"npc:3981": SCARLET_MONASTERY}, events={"npc:14828": "Darkmoon Faire"}, starter_places={18360: place})
    assert quest_start(_quest(), [("npc", 14828), ("npc", 3981)], [18360], facts)[0] == START_INSIDE
    assert quest_start(_quest(), [("npc", 14828)], [18360], facts)[0] == START_ITEM_INSIDE


def test_unplaced_quest_row_has_no_givers_and_carries_the_start() -> None:
    start = start_row(START_NONE)
    assert unplaced_quest_row(_quest(), True, start) == [7502, "Harnessing Shadows", 60, "N", [], 54, "warlock", True, start]


def test_unplaced_quest_row_shows_a_scaling_quest_at_its_minimum_and_skips_one_no_faction_takes() -> None:
    assert unplaced_quest_row(_quest(QuestLevel=-1), False, start_row(START_NONE))[2] == 54  # type: ignore[index]
    assert unplaced_quest_row(_quest(RequiredRaces=512), False, start_row(START_NONE)) is None


def test_event_names_use_the_client_holiday_for_a_holiday_and_its_phases_else_the_trimmed_description() -> None:
    events = [
        {"entry": 4, "holiday": 374, "description": "Darkmoon Faire (Elwynn Forest) - July 2020 - Darkmoon Faire Open"},
        {"entry": 23, "holiday": 0, "description": "Darkmoon Faire (Elwynn Forest) - July 2020 - Building Stage 1"},
        {"entry": 15, "holiday": 301, "description": "Fishing Extravaganza"},
        {"entry": 34, "holiday": 0, "description": "Fishing Extravaganza Turn-in"},
        {"entry": 90, "holiday": 0, "description": "Scourge Invasion - Attacking Winterspring"},
    ]
    names = event_names(events, {374: "Darkmoon Faire", 301: "Stranglethorn Fishing Extravaganza"})
    assert names == {4: "Darkmoon Faire", 23: "Darkmoon Faire", 15: "Stranglethorn Fishing Extravaganza", 34: "Stranglethorn Fishing Extravaganza", 90: "Scourge Invasion"}


def test_event_only_needs_every_spawn_to_be_an_events() -> None:
    spawns = [{"id": 1, "guid": 10}, {"id": 1, "guid": 11}, {"id": 2, "guid": 20}, {"id": 2, "guid": 21}]
    assert event_only(spawns, {10: 5, 11: 4, 20: 5}) == {1: 4}


class _Finder:
    """The four answers ``starter_place`` asks the item-page finder for."""

    def __init__(self, quests: tuple[int, ...] = (), inside: dict[str, Any] | None = None, sole: int | None = None, drop: dict[str, Any] | None = None) -> None:
        self._quests, self._inside, self._sole, self._drop = quests, inside, sole, drop

    def quests(self, item: int) -> list[int]:
        return list(self._quests)

    def instance_drop(self, item: int) -> dict[str, Any] | None:
        return self._inside

    def sole_instance(self, item: int) -> int | None:
        return self._sole

    def open_world_drop(self, item: int) -> dict[str, Any] | None:
        return self._drop


def _place(finder: _Finder) -> StarterPlace | None:
    return starter_place(cast(ItemSourceFinder, finder), 18360, {8: "The Head"})


def test_starter_place_prefers_a_quest_then_a_boss_then_a_shared_dungeon_pool_then_an_open_world_mob() -> None:
    boss = {"mobs": [["Immol'thar", 61, 61, 4.0, DIRE_MAUL, "boss"]], "more": 0}
    mob = {"mobs": [["Ghost Howl", 12, 12, 100.0, 1412, "Red Rocks", 61.0, 22.0, "rare"]]}
    assert _place(_Finder(quests=(8,), inside=boss)) == (START_ITEM_QUEST, "The Head", None, None, "", None, None)
    assert _place(_Finder(inside=boss, sole=SCARLET_MONASTERY)) == (START_ITEM_INSIDE, "", DIRE_MAUL, None, "", None, None)
    assert _place(_Finder(sole=DIRE_MAUL, drop=mob)) == (START_ITEM_INSIDE, "", DIRE_MAUL, None, "", None, None)
    assert _place(_Finder(drop=mob)) == (START_ITEM_DROP, "Ghost Howl", None, 1412, "Red Rocks", 61.0, 22.0)
    assert _place(_Finder(quests=(99,), drop={"mobs": []})) is None


def test_a_quest_nobody_offers_is_left_out_when_a_quest_of_its_title_is_offered() -> None:
    nobody, inside = start_row(START_NONE, area="Dire Maul"), start_row(START_INSIDE, "Captain Kromcrush", instance=DIRE_MAUL)
    quests = {
        1318: [1318, "Unfinished Gordok Business", 60, "N", [], 56, "", False, nobody],
        7703: [7703, "Unfinished Gordok Business", 60, "N", [], 56, "", True, inside],
        614: [614, "The Captain's Chest", 44, "N", [], 36, "", False, nobody],
        8551: [8551, "The Captain's Chest", 44, "N", [["npc", 1, "G", 1434, "", 1.0, 1.0, "N"]], 36, "", True, None],
        7181: [7181, "The Legend of Korrak", 60, "N", [], 51, "", False, nobody],
    }
    assert set(without_unoffered_copies(quests)) == {7703, 8551, 7181}
