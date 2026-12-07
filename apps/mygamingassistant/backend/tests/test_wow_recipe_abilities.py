"""Blizzard recipe ids (SkillLineAbility rows) mapped to the recipe spells our crafting files use."""
from __future__ import annotations

from scripts.wow_professions.abilities import ability_spells, recipe_colors, recipe_items


def test_only_profession_lines_with_a_spell_are_kept_in_id_order() -> None:
    rows = [
        {"ID": "2385", "SkillLine": "197", "Spell": "3848"},
        {"ID": "2359", "SkillLine": "197", "Spell": "2963"},
        {"ID": "7316", "SkillLine": "333", "Spell": "13262"},
        {"ID": "10", "SkillLine": "6", "Spell": "133"},  # a class skill line, not a profession
        {"ID": "11", "SkillLine": "197", "Spell": ""},
    ]
    assert ability_spells(rows, {197, 333}) == {"2359": 2963, "2385": 3848, "7316": 13262}


def test_colours_are_by_ability_id_and_skip_disenchant_and_spells_no_craft_has() -> None:
    spells = {"2359": 2963, "5000": 13262, "6000": 999}
    recipes = [{"spell": 2963, "yellow": 20, "grey": 40}, {"spell": 13262, "yellow": 20, "grey": 60}]
    assert recipe_colors(spells, recipes) == {"2359": [20, 40]}


def test_recipe_items_map_each_teaching_item_to_the_first_profession_that_has_it() -> None:
    files = {
        "tailoring": [
            {"learn": {"source": "item", "itemId": 14488}},
            {"learn": {"source": "trainer"}},
        ],
        "enchanting": [
            {"learn": {"source": "item", "itemId": 555}},
            {"learn": {"source": "item", "itemId": 14488}},
        ],
    }
    assert recipe_items(files) == {"555": "enchanting", "14488": "tailoring"}
