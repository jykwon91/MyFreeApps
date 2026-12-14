"""The simulator's enchant data: the armory's name and the effects worded for the engine (scripts/wow_sim_items)."""
from __future__ import annotations

from scripts.wow_food.tooltip import Effect, SpellBook
from scripts.wow_sim_items.enchant_fits import enchant_fits, spell_fits
from scripts.wow_sim_items.enchants import enchant_name, enchant_record, enchant_records


def _row(name: str, *effects: tuple[int, int, int], enchant_id: int = 1, duration: int = 0) -> dict[str, str]:
    row = {"ID": str(enchant_id), "Name_lang": name, "Duration": str(duration)}
    for i in range(3):
        kind, arg, points = effects[i] if i < len(effects) else (0, 0, 0)
        row.update({f"Effect_{i}": str(kind), f"EffectArg_{i}": str(arg), f"EffectPointsMin_{i}": str(points)})
    return row


def _aura(aura: int, amount: float, misc: int, index: int = 0) -> Effect:
    return Effect(index=index, effect=6, aura=aura, base_points=amount, misc=misc, period_ms=0, trigger=0)


def test_the_name_is_filled_in_the_way_the_armory_shows_it() -> None:
    assert enchant_name(_row("Stamina +$k2 and Armor +$k1", (4, 0, 40), (5, 7, 5))) == "Stamina +5 and Armor +40"


def test_stat_and_armor_effects_are_worded_as_item_lines() -> None:
    record = enchant_record(_row("Stamina +$k2 and Armor +$k1", (4, 0, 40), (5, 7, 5)), SpellBook())
    assert record == [1, "Stamina +5 and Armor +40", [["Equip", "+40 Armor"], ["Equip", "+5 Stamina"]], [], []]


def test_a_rating_stat_uses_the_item_wording() -> None:
    record = enchant_record(_row("Defense +$k1 and Stamina +$k2", (5, 12, 4), (5, 7, 10)), SpellBook())
    assert record[2] == [["Equip", "+4 Defense Rating"], ["Equip", "+10 Stamina"]]


def test_an_equip_spell_is_worded_from_its_auras() -> None:
    book = SpellBook(effects={
        13824: [_aura(29, 3, -1)],
        23796: [_aura(135, 24, 126), _aura(13, 8, 126, index=1)],
        1328947: [_aura(31, 8, 0)],
    })
    stats = enchant_record(_row("All Stats +3", (3, 13824, 0)), book)[2]
    assert stats == [["Equip", f"+3 {name}"] for name in ("Strength", "Agility", "Stamina", "Intellect", "Spirit")]
    assert enchant_record(_row("Healing Spells +24", (3, 23796, 0)), book)[2] == [
        ["Equip", "+24 Healing"], ["Equip", "+8 Spell Damage"],
    ]
    assert enchant_record(_row("Speed Increase", (3, 1328947, 0)), book)[2] == [
        ["Equip", "Increases movement speed by 8%."],
    ]


def test_an_equip_spell_with_an_unknown_aura_is_kept_whole_with_a_note() -> None:
    book = SpellBook(names={1317286: "Gnomish Shrink Ray"}, effects={1317286: [_aura(4, 0, 0)]})
    record = enchant_record(_row("Mystery Aura", (3, 1317286, 0)), book)
    assert record[2] == [["Equip", "spell 1317286: Gnomish Shrink Ray"]]
    assert record[3] == []
    assert record[4] == ["The client files can't word spell 1317286."]


def test_a_shield_spike_is_worded_as_damage_on_each_block() -> None:
    spike = Effect(index=0, effect=6, aura=43, base_points=25, misc=0, period_ms=0, trigger=0, variance=0.4)
    book = SpellBook(names={16624: "Thorium Shield Spike"}, effects={16624: [spike]})
    record = enchant_record(_row("Thorium Spike (20-30)", (3, 16624, 0)), book)
    assert record[2] == [["Equip", "Deals 20 to 30 Physical damage every time you block."]]
    assert record[4] == []


def test_a_stat_the_engine_has_no_place_for_refuses_the_enchant() -> None:
    record = enchant_record(_row("Mystery +$k1", (5, 999, 3)), SpellBook())
    assert record[2] == []
    assert record[3] == ["Client stat 999 has no engine stat."]


def test_a_row_with_no_effect_is_refused_rather_than_doing_nothing() -> None:
    assert enchant_record(_row("+7 Spirit"), SpellBook())[3] == ["The client row has no effect."]


def test_scope_damage_is_a_weapon_damage_line() -> None:
    assert enchant_record(_row("Scope (+7 Damage)", (2, 0, 7)), SpellBook())[2] == [["Equip", "+7 Weapon Damage"]]


def test_only_permanent_enchants_with_a_readable_name_are_kept() -> None:
    rows = [
        _row("Armor +$k1", (4, 0, 16), enchant_id=2),
        _row("Intellect +4", (5, 5, 4), enchant_id=3, duration=3600),
        _row("+$i Agility", (5, 3, 0), enchant_id=4),
    ]
    assert [record[:2] for record in enchant_records(rows, SpellBook(), {})] == [[2, "Armor +16"]]


def test_a_record_ends_with_what_applies_it_and_what_it_fits() -> None:
    rows = [_row("Armor +$k1", (4, 0, 16), enchant_id=2), _row("Armor +$k1", (4, 0, 8), enchant_id=5)]
    records = enchant_records(rows, SpellBook(), {2: ([13421], ["Back"])})
    assert [record[-2:] for record in records] == [[[13421], ["Back"]], [[], []]]


def _equipped(item_class: int, subclasses: int, inventory_types: int) -> dict[str, str]:
    return {
        "EquippedItemClass": str(item_class),
        "EquippedItemSubclass": str(subclasses),
        "EquippedItemInvTypes": str(inventory_types),
    }


def test_an_armor_enchant_fits_the_inventory_types_its_spell_targets() -> None:
    # Bracer (9), and a libram's head (1) and legs (7); a robe (20) is a chest.
    assert spell_fits(_equipped(4, 31, 1 << 9)) == ["Wrist"]
    assert spell_fits(_equipped(4, 31, (1 << 1) | (1 << 7))) == ["Head", "Legs"]
    assert spell_fits(_equipped(4, 30, (1 << 5) | (1 << 20))) == ["Chest"]


def test_a_shield_enchant_fits_a_shield_by_subclass_or_inventory_type() -> None:
    assert spell_fits(_equipped(4, 1 << 6, 0)) == ["Shield"]
    assert spell_fits(_equipped(4, 0, 1 << 14)) == ["Shield"]
    assert spell_fits(_equipped(4, 0, 1 << 23)) == ["Held In Off-hand"]


def test_a_weapon_enchant_fits_by_weapon_subclass() -> None:
    # One-handed axe (0), two-handed sword (8), bow (2), fishing pole (20: no slot).
    assert spell_fits(_equipped(2, 1 << 0, 0)) == ["One-Hand"]
    assert spell_fits(_equipped(2, (1 << 0) | (1 << 8), 0)) == ["One-Hand", "Two-Hand"]
    assert spell_fits(_equipped(2, (1 << 2) | (1 << 20), 0)) == ["Ranged"]


def test_enchant_fits_joins_the_enchant_item_effects_to_their_spells_targets() -> None:
    effects = [
        {"SpellID": "13661", "Effect": "53", "EffectMiscValue_0": "856"},
        {"SpellID": "99999", "Effect": "53", "EffectMiscValue_0": "856"},
        {"SpellID": "13661", "Effect": "6", "EffectMiscValue_0": "1"},
        {"SpellID": "20034", "Effect": "53", "EffectMiscValue_0": "1900"},
    ]
    equipped = [{"SpellID": "13661", **_equipped(4, 31, 1 << 9)}]
    assert enchant_fits(effects, equipped) == {856: ([13661, 99999], ["Wrist"]), 1900: ([20034], [])}
