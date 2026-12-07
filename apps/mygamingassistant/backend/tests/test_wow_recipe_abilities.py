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


def test_recipe_items_keep_what_a_tooltip_reads_for_the_first_profession_that_teaches_the_item() -> None:
    thread = {"id": 2320, "name": "Coarse Thread", "count": 1}
    cloth = {"id": 2589, "name": "Linen Cloth", "count": 4}
    files = {
        "tailoring": [
            {
                "name": "Runecloth Boots",
                "creates": {"id": 14100, "name": "Runecloth Boots", "count": 1, "quality": 2},
                "reagents": [cloth, thread],
                "learn": {"source": "item", "itemId": 14488, "item": "Pattern: Runecloth Boots", "skill": 235, "bop": True},
            },
            {"name": "Bolt", "reagents": [], "learn": {"source": "trainer"}},
        ],
        "enchanting": [
            {
                "name": "Enchant Bracer",
                "reagents": [thread],
                "learn": {"source": "item", "itemId": 555, "item": "Formula: Enchant Bracer", "skill": 10, "estimated": True},
            },
            {"name": "Other", "reagents": [], "learn": {"source": "item", "itemId": 14488, "item": "Pattern", "skill": 1}},
        ],
    }
    assert recipe_items(files) == {
        "reagents": {"2320": "Coarse Thread", "2589": "Linen Cloth"},
        "items": {
            "555": ["Formula: Enchant Bracer", "enchanting", 10, 1, "Enchant Bracer", None, [[2320, 1]]],
            "14488": ["Pattern: Runecloth Boots", "tailoring", 235, 2, "Runecloth Boots", [14100, "Runecloth Boots"], [[2589, 4], [2320, 1]]],
        },
    }
