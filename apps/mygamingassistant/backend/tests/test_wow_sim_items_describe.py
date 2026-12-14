"""Spells the client gives no tooltip, worded for the simulator (scripts/wow_sim_items/describe.py)."""
from __future__ import annotations

from scripts.wow_food.tooltip import AuraOptions, Effect, SpellBook, evaluate
from scripts.wow_sim_items.describe import describe_spell, fill_aura_options, fill_radii

SPELL_MASK = 0x4000 | 0x10000


def _effect(aura: int, amount: float, trigger: int = 0) -> Effect:
    return Effect(index=0, effect=6, aura=aura, base_points=amount, misc=0, period_ms=0, trigger=trigger)


def test_a_tooltip_wins() -> None:
    book = SpellBook(descriptions={1: "Restores $s1 mana."}, effects={1: [Effect(0, 30, 0, 200, 0, 0, 0)]})
    assert describe_spell(book, 1) == "Restores 200 mana."


def test_an_empty_tooltip_falls_back_to_the_aura_text() -> None:
    book = SpellBook(
        descriptions={1317999: ""},
        aura_descriptions={1317999: "In a Forest or Grassland area, Attack Power increased by an additional $w1."},
        effects={1317999: [_effect(99, 28)]},
    )
    assert describe_spell(book, 1317999) == "In a Forest or Grassland area, Attack Power increased by an additional 28."


def test_a_spell_cast_proc_is_worded_from_its_chance_cooldown_and_what_it_casts() -> None:
    book = SpellBook(
        descriptions={1299796: "Increases your Spirit by $s1%."},
        durations_ms={1299796: 10_000},
        effects={1248758: [_effect(42, 100, trigger=1299796)], 1299796: [_effect(137, 100)]},
        aura_options={1248758: AuraOptions(35, 0, 0, proc_cooldown_ms=45_000, proc_type_mask=SPELL_MASK)},
    )
    assert describe_spell(book, 1248758) == (
        "Your spellcasts have a 35% chance to increase your Spirit by 100% for 10 sec. "
        "Can only occur once every 45 sec."
    )


def test_a_proc_on_anything_but_your_spells_or_with_no_real_chance_is_not_guessed_at() -> None:
    effects = {1: [_effect(42, 0, trigger=2)], 2: [_effect(137, 100)]}
    descriptions = {2: "Increases your Spirit by $s1%."}
    struck = SpellBook(descriptions=descriptions, effects=effects, aura_options={1: AuraOptions(5, 0, 0, proc_type_mask=0x8)})
    unset = SpellBook(descriptions=descriptions, effects=effects, aura_options={1: AuraOptions(100, 0, 0, proc_type_mask=SPELL_MASK)})
    assert describe_spell(struck, 1) is None
    assert describe_spell(unset, 1) is None


def test_a_dummy_aura_has_no_words() -> None:
    assert describe_spell(SpellBook(effects={1317286: [_effect(4, 0)]}), 1317286) is None


def test_aura_options_fill_the_proc_chance_and_cooldown_tokens() -> None:
    book = SpellBook(descriptions={27867: "has a $h% chance. Can only occur once every $proccooldown sec."})
    fill_aura_options(book, [
        {"SpellID": "27867", "DifficultyID": "0", "ProcChance": "2", "ProcCharges": "0", "CumulativeAura": "0",
         "ProcCategoryRecovery": "60000", "ProcTypeMask_0": "139944"},
        {"SpellID": "27867", "DifficultyID": "1", "ProcChance": "50", "ProcCharges": "0", "CumulativeAura": "0",
         "ProcCategoryRecovery": "0", "ProcTypeMask_0": "0"},
    ])
    assert evaluate(book, 27867) == "has a 2% chance. Can only occur once every 60 sec."
    assert book.aura_options[27867].proc_type_mask == 139944


def test_a_proc_chance_of_101_is_the_client_s_none_set_and_stays_a_token() -> None:
    book = SpellBook(descriptions={1: "a $h% chance"}, aura_options={1: AuraOptions(101, 0, 0)})
    assert evaluate(book, 1) == "a $h% chance"


def test_radii_fill_the_yards_token() -> None:
    stamina = Effect(index=0, effect=35, aura=29, base_points=10, misc=2, period_ms=0, trigger=0)
    book = SpellBook(descriptions={12022: "Gives $M1 additional stamina to party members within $a1 yards."}, effects={12022: [stamina]})
    fill_radii(
        book,
        [{"SpellID": "12022", "EffectIndex": "0", "DifficultyID": "0", "EffectRadiusIndex_0": "12"}],
        [{"ID": "12", "Radius": "30"}],
    )
    assert describe_spell(book, 12022) == "Gives 10 additional stamina to party members within 30 yards."
