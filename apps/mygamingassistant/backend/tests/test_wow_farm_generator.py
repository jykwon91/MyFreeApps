"""Tests for the "Farm the materials" generator (``scripts/wow_farm``).

Pure functions over small hand-made rows, the builder over a stand-in finder,
then sanity checks on the committed data. No network.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from scripts.wow_farm import build
from scripts.wow_farm.farm_drops import (
    FALLBACK_MOBS,
    KIND_BOSS,
    KIND_FARM,
    KIND_REPUTATION,
    KIND_SCRIPTED,
    KIND_SLOW,
    KIND_TOWN,
    SHOWN_OTHERS,
    Candidate,
    SpawnPoint,
    attackable,
    expected_spawns,
    mob_kind,
    pool_spawn_shares,
    rank,
    shown_chance,
    slow_respawn,
    spawn_points,
    turn_shares,
)
from scripts.wow_food.recipe_sources import MOB_KIND_ELITE, MOB_KIND_FEW, MOB_KIND_RARE
from scripts.wow_world_map.factions import ALLIANCE_RACE_TEMPLATES, HORDE_RACE_TEMPLATES, FactionTemplate
from scripts.wow_world_map.placement import Placement
from scripts.wow_world_map.coords import ZoneBounds


def _spawn(guid: int, npc: int, game_map: int = 0, respawn: int = 300, x: float = 0.0) -> dict[str, Any]:
    return {"guid": guid, "id": npc, "map": game_map, "spawntimesecsmin": respawn, "position_x": x, "position_y": 0.0}


def _npc(**changes: Any) -> dict[str, Any]:
    row = {
        "Name": "Mob", "Rank": 0, "Faction": 14, "CreatureType": 7, "MinLevel": 50, "MaxLevel": 51,
        "NpcFlags": 0, "UnitFlags": 0,
    }
    return {**row, **changes}


def _template(template_id: int, faction: int, group: int = 0, friend_group: int = 0, friends: tuple[int, ...] = ()) -> FactionTemplate:
    return FactionTemplate(
        id=template_id, faction=faction, faction_group=group, friend_group=friend_group,
        enemy_group=0, enemies=(), friends=friends,
    )


def _reactions() -> dict[int, FactionTemplate]:
    races = {t: _template(t, 1000 + t, group=2) for t in ALLIANCE_RACE_TEMPLATES}
    races.update({t: _template(t, 2000 + t, group=4) for t in HORDE_RACE_TEMPLATES})
    return {
        **races,
        14: _template(14, 14),
        11: _template(11, 72, friend_group=2),  # a Stormwind guard: friendly to the Alliance group
        414: _template(414, 576),  # Timbermaw
    }


def _candidate(name: str, chance: float, kind: str = KIND_FARM, zone: int = 1, spawns: float = 5, npc: int = 1) -> Candidate:
    return Candidate(npc, name, chance, spawns, kind, zone, 50, 51)


# --- spawn points ------------------------------------------------------------------------------------------


def test_shared_spawn_points_are_split_between_the_creatures_that_take_turns() -> None:
    points, caps = spawn_points(
        [_spawn(1, 10), _spawn(2, 0), _spawn(3, 10, game_map=33), _spawn(4, 10)],
        [{"guid": 2, "entry": 10}, {"guid": 2, "entry": 11}],
        [], [], [],
        event_guids={4}, maps={0},
    )
    assert [p.share for p in points[10]] == [1.0, 0.5]
    assert [p.share for p in points[11]] == [0.5]
    assert caps == {}


def test_a_creature_spawn_group_names_the_takers_and_caps_them() -> None:
    points, caps = spawn_points(
        [_spawn(1, 0), _spawn(2, 0), _spawn(3, 0), _spawn(4, 0)],
        [],
        [{"Id": 7, "Type": 0}, {"Id": 8, "Type": 1}],
        # Guid 4 belongs to a game object group, so it isn't a creature's.
        [{"Id": 7, "Guid": 1}, {"Id": 7, "Guid": 2}, {"Id": 7, "Guid": 3}, {"Id": 8, "Guid": 4}],
        [{"Id": 7, "Entry": 20, "MaxCount": 1}, {"Id": 8, "Entry": 21, "MaxCount": 0}],
        event_guids=set(), maps={0},
    )
    assert len(points[20]) == 3
    assert 21 not in points
    assert caps == {(7, 20): 1}
    assert expected_spawns(points[20], caps) == 1


def test_a_group_chance_weights_who_takes_the_shared_point() -> None:
    assert turn_shares([1, 2, 3], {1: 80}) == {1: 0.8, 2: 0.1, 3: 0.1}
    assert turn_shares([1, 2], {}) == {1: 0.5, 2: 0.5}
    assert turn_shares([1, 2], {1: 5, 2: 5}) == {1: 0.5, 2: 0.5}
    points, _ = spawn_points(
        [_spawn(1, 0)],
        [],
        [{"Id": 7, "Type": 0}],
        [{"Id": 7, "Guid": 1}],
        [{"Id": 7, "Entry": 20, "MaxCount": 0, "Chance": 90}, {"Id": 7, "Entry": 21, "MaxCount": 0, "Chance": 0}],
        event_guids=set(), maps={0},
    )
    assert [points[npc][0].share for npc in (20, 21)] == [0.9, 0.1]


def test_a_single_source_is_not_called_an_outlier() -> None:
    assert not rank([_candidate("Only", 85.0)]).outlier


def test_a_pool_keeps_only_its_limit_up() -> None:
    creatures = [_spawn(g, 30) for g in (1, 2, 3, 4)] + [_spawn(g, 31) for g in (5, 6)]
    shares = pool_spawn_shares(
        creatures,
        [{"pool_entry": 1, "guid": g} for g in (1, 2, 3, 4)],
        [{"pool_entry": 2, "id": 31}],
        [{"entry": 1, "max_limit": 1}, {"entry": 2, "max_limit": 0}],
    )
    # Pool 2 has no limit, so its spawns are all up.
    assert shares == {1: 0.25, 2: 0.25, 3: 0.25, 4: 0.25}
    points, caps = spawn_points(creatures, [], [], [], [], set(), {0}, shares)
    assert expected_spawns(points[30], caps) == 1
    assert expected_spawns(points[31], caps) == 2


def test_half_an_hour_or_longer_to_respawn_is_slow() -> None:
    assert slow_respawn([SpawnPoint(_spawn(1, 1, respawn=1800))])
    assert not slow_respawn([SpawnPoint(_spawn(1, 1, respawn=300)), SpawnPoint(_spawn(2, 1, respawn=1800))])
    assert not slow_respawn([])


# --- why a mob isn't a farm --------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("changes", "spawns", "kind"),
    [
        ({}, 12, KIND_FARM),
        ({}, 3, MOB_KIND_FEW),
        ({"Rank": 1}, 12, MOB_KIND_ELITE),
        ({"Rank": 2}, 12, MOB_KIND_RARE),
        ({"Rank": 4}, 12, MOB_KIND_RARE),
        ({"Rank": 3}, 12, KIND_BOSS),
        ({"Faction": 11}, 12, KIND_TOWN),
        ({"Faction": 414}, 12, KIND_REPUTATION),
        ({"CreatureType": 8}, 12, KIND_SCRIPTED),
        ({"MinLevel": 1, "MaxLevel": 60}, 12, KIND_SCRIPTED),
        ({"NpcFlags": 2}, 12, KIND_SCRIPTED),
    ],
)
def test_mob_kind(changes: dict[str, Any], spawns: float, kind: str) -> None:
    assert mob_kind(_npc(**changes), spawns, _reactions()) == kind


def test_scenery_cannot_be_attacked() -> None:
    assert attackable(_npc())
    assert not attackable(_npc(UnitFlags=0x2))
    assert not attackable(_npc(UnitFlags=0x2000000))


# --- ranking -----------------------------------------------------------------------------------------------


def test_farm_mobs_rank_by_drop_chance_and_the_rest_are_kept_apart() -> None:
    ranked = rank([
        _candidate("Low", 2.0),
        _candidate("High", 6.0),
        _candidate("Noise", 0.4),
        _candidate("Guard", 100.0, kind=KIND_TOWN),
        _candidate("Brute", 9.0, kind=MOB_KIND_ELITE),
    ])
    assert [c.name for c in ranked.mobs] == ["High", "Low"]
    assert ranked.lower == 1
    assert [c.name for c in ranked.others] == ["Guard", "Brute"]
    assert ranked.other_counts == {MOB_KIND_ELITE: 1, KIND_TOWN: 1}
    # The 100% guard is far above the first farm row, which is not itself suspect.
    assert not ranked.outlier


def test_one_row_per_name_and_zone_weighted_by_how_many_there_are() -> None:
    ranked = rank([
        _candidate("Imp", 10.0, spawns=3, npc=1),
        _candidate("Imp", 2.0, spawns=1, npc=2),
        _candidate("Imp", 5.0, zone=2, npc=3),
    ])
    assert [(c.zone, c.chance, c.spawns) for c in ranked.mobs] == [(1, 8.0, 4), (2, 5.0, 5)]


def test_a_farmable_mob_is_not_repeated_among_the_rest() -> None:
    ranked = rank([_candidate("Imp", 5.0), _candidate("Imp", 5.0, kind=MOB_KIND_FEW, zone=2)])
    assert ranked.others == []
    assert ranked.other_counts == {}


def test_with_nothing_at_one_percent_the_likeliest_few_are_listed() -> None:
    ranked = rank([_candidate(f"M{i}", 0.1 + i / 100) for i in range(FALLBACK_MOBS + 3)])
    assert len(ranked.mobs) == FALLBACK_MOBS
    assert ranked.lower == 3


def test_only_the_likeliest_others_are_listed_but_all_are_counted() -> None:
    ranked = rank([_candidate(f"E{i}", 5.0, kind=MOB_KIND_RARE) for i in range(SHOWN_OTHERS + 2)])
    assert len(ranked.others) == SHOWN_OTHERS
    assert ranked.other_counts == {MOB_KIND_RARE: SHOWN_OTHERS + 2}
    assert ranked.mobs == []
    assert not ranked.outlier


@pytest.mark.parametrize(("second", "outlier"), [(20.0, True), (40.0, False)])
def test_a_first_row_far_above_everything_else_is_flagged(second: float, outlier: bool) -> None:
    assert rank([_candidate("Top", 85.0), _candidate("Next", second)]).outlier is outlier


def test_a_real_drop_never_reads_zero() -> None:
    assert shown_chance(17.24) == 17.2
    assert shown_chance(0.456) == 0.46
    assert shown_chance(0.0001) == 0.01


# --- the builder -------------------------------------------------------------------------------------------


def test_material_ids_cover_recipes_smelts_makers_and_cooking() -> None:
    documents = [{
        "recipes": [{"reagents": [{"id": 1}]}],
        "smelting": [{"reagents": [{"id": 2}]}],
        "makers": {"9": {"reagents": [{"id": 3}]}},
    }]
    assert build.material_ids(documents, {"foods": [{"reagents": [{"id": 4}]}]}) == {1, 2, 3, 4}


class _FakeFinder:
    """What ``FarmDrops`` asks of an ``ItemSourceFinder``."""

    def __init__(self, npcs: dict[int, dict[str, Any]], chances: dict[int, float]) -> None:
        self._npcs = npcs
        self._chances = chances
        self._reactions = _reactions()
        self._zones: list[ZoneBounds] = []
        self._art = None

    def _npc_chances(self, item: int) -> dict[int, float]:
        return self._chances

    def in_instance(self, row: dict[str, Any]) -> bool:
        return bool(row.get("Instanced"))

    def _farm_spot(self, spots: list[tuple[float, float, Placement]]) -> list[object]:
        return spots[0][2].as_row()

    def _world_levels(self, item: int) -> list[int] | None:
        return None

    def instance_drop(self, item: int) -> None:
        return None


STORMWIND, ELWYNN = 1453, 1429


def _place_by_x(*args: Any, **kwargs: Any) -> Placement:
    zone_id = int(args[3])
    return Placement(ZoneBounds(zone_id, f"Zone {zone_id}", 0, 0, 1, 0, 1), "Camp", 10.0, 20.0)


def _material(monkeypatch: pytest.MonkeyPatch, npcs: dict[int, dict[str, Any]], chances: dict[int, float], spawns: list[dict[str, Any]]) -> dict[str, Any]:
    monkeypatch.setattr(build, "place", _place_by_x)
    points, caps = spawn_points(spawns, [], [], [], [], set(), {0})
    return build.FarmDrops(_FakeFinder(npcs, chances), points, caps).material(1)  # type: ignore[arg-type]


def _camp(npc: int, zone: int, count: int, respawn: int = 300) -> list[dict[str, Any]]:
    return [_spawn(npc * 1000 + zone * 10 + i, npc, respawn=respawn, x=zone) for i in range(count)]


def test_a_mob_gets_a_row_per_zone_it_camps_in_but_never_a_capital(monkeypatch: pytest.MonkeyPatch) -> None:
    record = _material(
        monkeypatch,
        {1: _npc(Name="Citizen"), 2: _npc(Name="Wolf")},
        {1: 30.0, 2: 5.0},
        _camp(1, STORMWIND, 9) + _camp(2, ELWYNN, 6) + _camp(2, STORMWIND, 6) + _camp(2, 1436, 1),
    )
    assert [(row[0], row[4], row[9]) for row in record["mobs"]] == [("Wolf", ELWYNN, 6)]
    assert [(row[0], row[8]) for row in record["others"]] == [("Citizen", KIND_TOWN)]


def test_slow_spawns_and_unplaced_creatures_are_not_ranked(monkeypatch: pytest.MonkeyPatch) -> None:
    record = _material(
        monkeypatch,
        {1: _npc(Name="Slow"), 2: _npc(Name="Summoned"), 3: _npc(Name="Never")},
        {1: 8.0, 2: 50.0, 3: 0.0},
        _camp(1, ELWYNN, 8, respawn=7200),
    )
    assert "mobs" not in record
    assert [(row[0], row[8]) for row in record["others"]] == [("Slow", KIND_SLOW)]
    assert record["unplaced"] == 1


def test_only_mobs_outside_dungeons_count_as_having_no_spawn_to_list(monkeypatch: pytest.MonkeyPatch) -> None:
    record = _material(monkeypatch, {1: _npc(Name="Boss", Instanced=True), 2: _npc(Name="Event")}, {1: 20.0, 2: 20.0}, [])
    assert record == {"unplaced": 1}


def test_a_material_no_creature_drops_has_an_empty_record(monkeypatch: pytest.MonkeyPatch) -> None:
    assert _material(monkeypatch, {}, {}, []) == {}


# --- the committed data ------------------------------------------------------------------------------------


def _committed() -> dict[str, Any]:
    return json.loads((build.CLASSIC_DIR / "farmDrops.json").read_text(encoding="utf-8"))


def test_the_data_is_beside_its_license() -> None:
    assert (build.CLASSIC_DIR / "LICENSE").read_bytes() == build.CLASSIC_LICENSE.read_bytes()
    assert (build.CLASSIC_DIR / "README.md").exists()
    assert Path(build.CLASSIC_DIR).name == "classic"


def test_every_row_is_complete_and_ranked() -> None:
    data = _committed()
    assert data["mobColumns"] == build.FARM_MOB_COLUMNS
    for item, record in data["items"].items():
        chances = [row[3] for row in record.get("mobs", [])]
        assert chances == sorted(chances, reverse=True), item
        for row in record.get("mobs", []):
            assert row[8] == KIND_FARM and row[3] > 0 and str(row[4]) in data["zones"], (item, row)
        for row in record.get("others", []):
            assert row[8] != KIND_FARM and row[3] > 0, (item, row)


@pytest.mark.parametrize("item", ["14047", "14256", "12662"])
def test_common_materials_have_mobs_to_farm(item: str) -> None:
    assert len(_committed()["items"][item]["mobs"]) >= 5


def test_city_guards_are_never_ranked() -> None:
    for record in _committed()["items"].values():
        assert not [row for row in record.get("mobs", []) if row[0] == "Stormwind Royal Guard"]
