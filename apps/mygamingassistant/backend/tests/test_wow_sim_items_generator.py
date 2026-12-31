"""The simulator's item data: what is worded, what is refused (scripts/wow_sim_items)."""
from __future__ import annotations

from typing import Any

import pytest

from scripts.wow_food.tooltip import SpellBook
from scripts.wow_items.formula import BudgetTables
from scripts.wow_sim_items.effects import item_effects, set_bonuses
from scripts.wow_sim_items.records import COLUMNS, Context, build_record, is_candidate
from scripts.wow_sim_items.shield_block import ERA_NOTE, block_value, observed_block


def _sparse(*stats: tuple[int, int], **overrides: Any) -> dict[str, str]:
    row = {
        "ID": "1", "Display_lang": "Sturdy Helm", "OverallQualityID": "3", "InventoryType": "1",
        "ItemLevel": "60", "RequiredLevel": "55", "QualityModifier": "0", "AllowableClass": "-1",
        "Flags_4": "0", "ItemDelay": "0", "DmgVariance": "0",
    }
    for i in range(10):
        stat_id, percent = stats[i] if i < len(stats) else (-1, 0)
        row[f"StatModifier_bonusStat_{i}"] = str(stat_id)
        row[f"StatPercentEditor_{i}"] = str(percent)
    row.update({k: str(v) for k, v in overrides.items()})
    return row


def _context(**overrides: Any) -> Context:
    budget = {f"{q}F_{s}": "20" for q in ("Good", "Superior", "Epic") for s in range(5)}
    values: dict[str, Any] = {
        "budget": BudgetTables(
            rand_prop_points={60: budget}, armor_quality={}, armor_shield={60: {"Quality_3": "1800"}},
            armor_total={}, armor_location={},
            damage={"ItemDamageOneHand": {}, "ItemDamageThrown": {}},
        ),
        "subclass_names": {(4, 4): "Plate", (4, 6): "Shield", (2, 16): "Thrown"},
        "observed_block": {(60, 3): 40},
        "era_block": {},
        "suffix_ids": frozenset(),
        "classic_ids": frozenset({1}),
    }
    return Context(**{**values, **overrides})


def _record(sparse: dict[str, str], item: dict[str, str] | None = None, **context: Any) -> dict[str, Any]:
    item = item or {"ClassID": "4", "SubclassID": "4"}
    return dict(zip(COLUMNS, build_record(sparse, item, [], [], 0, _context(**context))))


def test_stats_are_worded_in_the_client_units() -> None:
    record = _record(_sparse((7, 5000), (12, 4500), (37, 5000), (51, 2500)))
    assert record["stats"] == {"stamina": 10}
    assert record["resistances"] == {"fire": 5}
    assert record["effects"] == [["Equip", "+9 Defense Rating"], ["Equip", "+10 Expertise Rating"]]
    assert record["missing"] == []


def test_a_negative_stat_is_worded_with_one_sign() -> None:
    assert _record(_sparse((14, -5000)))["effects"] == [["Equip", "-10 Parry Rating"]]


def test_a_stat_the_engine_has_no_place_for_refuses_the_item() -> None:
    assert _record(_sparse((1, 5000)))["missing"] == ["Client stat 1 (+10) has no engine stat."]


@pytest.mark.parametrize("modifier", [0, 70])
def test_bonus_armor_is_the_stat_line_never_the_modifier(modifier: int) -> None:
    assert _record(_sparse((50, 5000), QualityModifier=modifier))["armor"] == 10


def test_a_modifier_without_a_bonus_armor_line_gives_no_armor() -> None:
    assert _record(_sparse(QualityModifier=70))["armor"] is None


def test_a_weapon_without_known_damage_is_refused() -> None:
    record = _record(_sparse(InventoryType=13), {"ClassID": "2", "SubclassID": "7"})
    assert "The client files don't give this weapon's damage." in record["missing"]


def test_a_shield_carries_its_block_value() -> None:
    record = _record(_sparse(InventoryType=14), {"ClassID": "4", "SubclassID": "6"})
    assert record["effects"] == [["Stat", "40 Block"]]
    assert record["armor"] == 1800


def test_a_random_suffix_item_is_refused() -> None:
    assert "random suffix" in _record(_sparse((7, 5000)), suffix_ids=frozenset({1}))["missing"][0]


def test_a_thrown_weapon_has_no_subclass_as_captured() -> None:
    assert _record(_sparse(InventoryType=25), {"ClassID": "2", "SubclassID": "16"})["subclass"] is None


@pytest.mark.parametrize(("field", "value"), [("InventoryType", 4), ("InventoryType", 24), ("RequiredLevel", 61)])
def test_shirts_ammunition_and_higher_levels_are_not_candidates(field: str, value: int) -> None:
    assert is_candidate(_sparse())
    assert not is_candidate(_sparse(**{field: value}))


def test_block_comes_from_forever_tooltips_first_then_era_with_a_note() -> None:
    observed = observed_block([{"itemLevel": 60, "quality": 3, "effects": [{"kind": "Stat", "text": "39 Block"}]}])
    era = {60: {"Superior": "40.000000"}, 61: {"Superior": "41.000000"}}
    assert block_value(60, 3, observed, era) == (39, None)
    assert block_value(61, 3, observed, era) == (41, ERA_NOTE)
    assert block_value(70, 3, observed, era) == (None, None)


def _book(descriptions: dict[int, str]) -> SpellBook:
    return SpellBook(names={9: "Mystery"}, descriptions=descriptions)


def test_an_effect_keeps_its_words_even_when_they_cannot_be_filled_in() -> None:
    rows = [{"TriggerType": "1", "SpellID": "9"}]
    effects, notes = item_effects(rows, _book({9: "Has a $h% chance to smite."}), {})
    assert effects == [["Equip", "Has a $h% chance to smite."]]
    assert notes == ["The client files can't word the Equip effect of spell 9."]


def test_set_bonuses_are_listed_by_pieces() -> None:
    rows = [{"ItemSetID": "5", "Threshold": str(n), "SpellID": str(n)} for n in (3, 2)]
    bonuses, notes = set_bonuses(rows, _book({2: "+8 All Resistances.", 3: "+30 Attack Power."}))
    assert bonuses == {5: [[2, "+8 All Resistances."], [3, "+30 Attack Power."]]}
    assert notes == {}


def test_a_new_item_with_only_bonus_armor_is_not_taken_for_a_random_suffix() -> None:
    record = _record(_sparse((50, 5000), ID=2))
    assert "A new Forever item with no stats or effects: probably a random suffix." not in record["missing"]
    assert _record(_sparse(ID=2))["missing"] == ["A new Forever item with no stats or effects: probably a random suffix."]
