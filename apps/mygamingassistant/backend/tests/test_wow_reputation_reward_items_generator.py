"""Tooltips for reputation rewards outside the item list."""
from __future__ import annotations

from scripts.wow_food.tooltip import Effect, SpellBook
from scripts.wow_reputation.reward_items import effect_lines, item_effect_rows, other_items
from scripts.wow_reputation.rewards import ITEM_COLUMNS

SIGN = 1288261
UNKNOWN = 2
LEARN = 4
BOOK = SpellBook(
    descriptions={SIGN: "Display a sign for $d.", UNKNOWN: "Restores $s9 health.", 3: ""},
    durations_ms={SIGN: 60000},
    effects={LEARN: [Effect(index=0, effect=36, aura=0, base_points=0, misc=0, period_ms=0, trigger=0)]},
)


def _effect(spell: int, trigger: int = 0, cooldown: int = -1, row_id: int = 1) -> dict[str, str]:
    return {"ID": str(row_id), "SpellID": str(spell), "TriggerType": str(trigger), "CoolDownMSec": str(cooldown)}


def test_a_use_effect_reads_as_the_client_words_it_with_the_spells_cooldown() -> None:
    lines, hidden = effect_lines([_effect(SIGN)], BOOK, {SIGN: 1800000})
    assert lines == ["Use: Display a sign for 1 min. (30 min cooldown)"]
    assert hidden == 0


def test_effects_the_files_cannot_fill_in_are_counted_not_guessed() -> None:
    lines, hidden = effect_lines([_effect(UNKNOWN), _effect(3, trigger=1)], BOOK, {})
    assert (lines, hidden) == ([], 2)


def test_learning_triggers_have_no_tooltip_line() -> None:
    assert effect_lines([_effect(SIGN, trigger=6)], BOOK, {}) == ([], 0)


def test_the_textless_learn_spell_is_not_called_a_hidden_effect() -> None:
    assert effect_lines([_effect(LEARN)], BOOK, {}) == ([], 0)


def test_a_category_cooldown_counts_when_there_is_no_other() -> None:
    lines, _ = effect_lines([{**_effect(SIGN), "CategoryCoolDownMSec": "120000"}], BOOK, {})
    assert lines == ["Use: Display a sign for 1 min. (2 min cooldown)"]


def test_item_effects_come_back_in_tooltip_order() -> None:
    effects = {10: _effect(SIGN, row_id=10), 11: {**_effect(UNKNOWN, row_id=11), "LegacySlotIndex": "-1"}}
    links = [{"ItemID": "7", "ItemEffectID": "10"}, {"ItemID": "7", "ItemEffectID": "11"}]
    assert [r["ID"] for r in item_effect_rows(links, effects)[7]] == ["11", "10"]


def _reward(item_id: int, teaches: list[object] | None = None) -> list[object]:
    values = {
        "id": item_id, "name": f"Item {item_id}", "quality": 3, "faction": 469, "rank": "Neutral",
        "inventoryType": 0, "buy": None, "skillLine": 2942 if item_id == 1 else None, "skill": 125, "teaches": teaches,
    }
    return [values.get(column) for column in ITEM_COLUMNS]


def test_only_rewards_with_no_gear_row_and_no_known_recipe_are_written() -> None:
    items = other_items(
        [_reward(1), _reward(2), _reward(3, teaches=[5, "Thing", None])],
        ITEM_COLUMNS,
        {"469": ["Alliance", "alliance"]},
        {2},
        {1: {"Bonding": "1", "RequiredLevel": "1", "Description_lang": "Open for business!"}},
        {1: [_effect(SIGN)]},
        BOOK,
        {},
        lambda _: 0,
        {2942: "First Aid"},
    )
    assert list(items) == ["1"]
    assert items["1"] == {
        "name": "Item 1", "quality": "rare", "bind": 1, "slot": None, "armor": None, "requiredLevel": 1,
        "faction": "Alliance", "rank": "Neutral", "skill": ["First Aid", 125], "buyPrice": None,
        "effects": ["Use: Display a sign for 1 min."], "hiddenEffects": 0, "description": "Open for business!",
    }
