"""The armor enchants outside Enchanting: client wording to stats, and which items become records."""
import json

import pytest

from scripts.wow_enchant_appliers import build
from scripts.wow_enchant_appliers.effects import enchant_stats
from scripts.wow_enchant_appliers.records import NOT_IN_CLIENT, NO_SOURCE, Data, build_appliers


def _sparse(name: str, level: int = 0, classes: int = -1) -> dict[str, str]:
    return {"Display_lang": name, "RequiredLevel": str(level), "AllowableClass": str(classes)}


def _enchant(enchant_id: int, spell: int, fits: list[str], lines: list[str], name: str = "") -> dict:
    return {"id": enchant_id, "name": name or lines[0], "effects": [["stat", line] for line in lines],
            "spells": [spell], "fits": fits}


def _casts(spell: int, trigger: int = 0) -> list[dict[str, str]]:
    return [{"SpellID": str(spell), "TriggerType": str(trigger)}]


def _data(**changes) -> Data:
    quest = {
        "entry": 7484, "ReqItemId1": 500, "ReqItemCount1": 4, "RewItemId1": 100, "MinLevel": 58,
        "RequiredMinRepFaction": 0, "RequiredMinRepValue": 0, "RewOrReqMoney": -5,
    }
    values = {
        "enchants": [
            _enchant(1, 11, ["Head", "Legs"], ["+8 Spell Damage", "+8 Healing"]),
            _enchant(2, 12, ["Chest"], ["+40 Armor", "+6 Spell Power"]),
            _enchant(3, 13, ["Head"], ["+100 Stamina"]),
            _enchant(4, 14, ["Feet"], ["+7 Stamina"]),
            _enchant(5, 15, ["Chest"], ["+4 Stamina"]),
            _enchant(6, 16, ["1H Weapon"], ["+5 Strength"]),
        ],
        "item_level_min": {2: 35},
        "sparse": {
            100: _sparse("Arcanum"), 200: _sparse("Kit", level=50), 400: _sparse("Placeholder"),
            500: _sparse("Turn-in"), 600: _sparse("Formula"),
        },
        "item_effects": {100: _casts(11), 200: _casts(12), 300: _casts(13), 400: _casts(14), 600: _casts(15, 6),
                         700: _casts(16)},
        "enchanting_spells": frozenset(),
        "kit_recipes": {200: 999},
        "dump": {
            "item_template": [], "npc_vendor": [], "npc_vendor_template": [],
            "quest_template": [quest],
            "creature_template": [{"Entry": 1, "Name": "Keeper"}],
            "creature_questrelation": [{"id": 1, "quest": 7484}],
        },
    }
    return Data(**{**values, **changes})


def test_a_quest_enchant_and_a_kit_are_recorded_with_their_sources():
    appliers, _ = build_appliers(_data())
    arcanum, kit = appliers
    assert (arcanum["name"], arcanum["level"], arcanum["craft"], arcanum["confirmed"]) == ("Arcanum", 58, None, True)
    assert arcanum["materials"] == [{"id": 500, "name": "Turn-in", "count": 4}]
    assert arcanum["how"]["npcs"] == ["Keeper"]
    assert arcanum["goldCopper"] == 5
    assert "quest 7484" in arcanum["source"]
    assert arcanum["stats"] == {"spell_power": 8}
    assert (kit["craft"], kit["level"], kit["itemLevelMin"], kit["how"]) == ({"professionId": 165, "spell": 999}, 50, 35, None)
    assert (kit["stats"], kit["armor"]) == ({"spell_power": 6}, 40)


def test_what_cannot_be_sourced_is_left_out_with_why():
    _, excluded = build_appliers(_data())
    assert [(row["itemId"], row["reason"]) for row in excluded] == [(300, NOT_IN_CLIENT), (400, NO_SOURCE)]


def test_an_unworded_line_uses_the_enchants_client_name():
    assert enchant_stats("Armor +125", ["spell 15343: Armor +125"]) == ("Armor +125", {}, 125)
    assert enchant_stats("x", ["Defense +7", "Block Value +15"]) == (
        "Defense +7, Block Value +15", {"defense": 7, "block_value": 15}, 0,
    )


def test_wording_it_cannot_read_stops_the_run():
    with pytest.raises(SystemExit):
        enchant_stats("Fishing +2", ["Fishing +2"])


def test_the_committed_file_cites_every_entry_and_names_real_recipes():
    data = json.loads(build.OUT_PATH.read_text(encoding="utf-8"))
    recipes = {r["spell"] for r in build._recipes("leatherworking")}
    assert data["appliers"] and data["excluded"]
    for applier in data["appliers"]:
        assert applier["source"]
        if applier["craft"]:
            assert applier["craft"]["spell"] in recipes
        else:
            assert applier["how"]["npcs"] and (applier["materials"] or applier["goldCopper"])
