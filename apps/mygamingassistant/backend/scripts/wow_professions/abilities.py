"""Blizzard's recipe ids → the recipe spells our crafting files are keyed by.

    python -m scripts.wow_professions.abilities

The Profile API's ``/professions`` lists a character's known recipes by the
client's ``SkillLineAbility`` row id (Bolt of Linen Cloth = 2359), not the
spell (2963) that ``data/professions/crafting/<profession>.json`` uses. The
character page joins the two through
``data/character/recipeSpells.json``: ``{"spells": {"<ability id>": spell}}``
for every profession skill line, from the Forever client (wago.tools, the
pinned build). Game data © Blizzard Entertainment. Never hand-edit it; re-run this.

The same run writes ``data/character/recipeColors.json``: ``{"colors": {"<ability id>": [yellow, grey]}}``
for every recipe the seven crafting files colour, so the phone and the website colour a known recipe
from one ~40 KB file instead of loading a profession's whole recipe file. Written after
``scripts.wow_professions.build``, whose crafting files it reads.

It also writes ``data/professions/crafting/recipeItems.json``: ``{"reagents": {"<id>": name}, "items": {"<item id>": row}}``
for every item that teaches a recipe (see ``recipe_items`` for the row), so an item's tooltip reads that one
~250 KB file instead of a crafting file, and the phone never bundles the seven crafting files.
"""
from __future__ import annotations

import json
from collections.abc import Iterable, Mapping
from typing import Any

from scripts.wow_gear.build import write_json
from scripts.wow_gear.loot import as_int
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_professions.build import CRAFTING_SKILL_LINES, DATA_DIR, PROFESSIONS
from scripts.wow_world_map.sources import wago_table

RECIPE_SPELLS_FILE = WOW_DATA_DIR / "character" / "recipeSpells.json"
RECIPE_COLORS_FILE = WOW_DATA_DIR / "character" / "recipeColors.json"
RECIPE_ITEMS_FILE = DATA_DIR / "recipeItems.json"
# Known "recipes" that aren't crafts. Disenchant has skill numbers in the client but gives no
# skill-ups (Classic rule), so colouring it would mislead: it stays uncoloured.
NOT_A_RECIPE_SPELLS = frozenset({13262})


def ability_spells(rows: Iterable[Mapping[str, str]], skill_lines: Iterable[int]) -> dict[str, int]:
    """Ability id → spell for the given skill lines, by ability id."""
    lines = set(skill_lines)
    spells = {
        as_int(row["ID"]): as_int(row["Spell"])
        for row in rows
        if as_int(row["SkillLine"]) in lines and as_int(row["ID"]) and as_int(row["Spell"])
    }
    return {str(ability): spells[ability] for ability in sorted(spells)}


def recipe_colors(spells: Mapping[str, int], recipes: Iterable[Mapping[str, int]]) -> dict[str, list[int]]:
    """Ability id → [yellow, grey] for each ability whose spell is a coloured craft in ``recipes``."""
    skill_numbers = {r["spell"]: [r["yellow"], r["grey"]] for r in recipes if r["spell"] not in NOT_A_RECIPE_SPELLS}
    return {ability: skill_numbers[spell] for ability, spell in spells.items() if spell in skill_numbers}


def crafting_files() -> dict[str, list[Mapping[str, Any]]]:
    """Each crafting profession's recipes, as the profession build wrote them, in the build's profession order."""
    return {name: json.loads((DATA_DIR / f"{name}.json").read_text("utf-8"))["recipes"] for name in PROFESSIONS}


# Bit flags in a recipe item's row.
ESTIMATED = 1
BOP = 2


def recipe_items(files: Mapping[str, Iterable[Mapping[str, Any]]]) -> dict[str, Any]:
    """What a recipe item's tooltip reads, for each item that teaches a recipe, by item id.

    The first profession (in ``files`` order) and recipe that teaches the item wins. A row is
    ``[item name, profession, skill, flags, recipe name, [made item id, name] | None, [[reagent id, count], ...]]``
    (flags: ``ESTIMATED`` | ``BOP``); ``reagents`` names every reagent id once.
    """
    rows: dict[int, list[Any]] = {}
    names: dict[int, str] = {}
    for profession, recipes in files.items():
        for recipe in recipes:
            learn = recipe["learn"]
            if learn["source"] != "item" or learn["itemId"] in rows:
                continue
            creates = recipe.get("creates")
            for reagent in recipe["reagents"]:
                names[reagent["id"]] = reagent["name"]
            rows[learn["itemId"]] = [
                learn["item"],
                profession,
                learn["skill"],
                (ESTIMATED if learn.get("estimated") else 0) | (BOP if learn.get("bop") else 0),
                recipe["name"],
                [creates["id"], creates["name"]] if creates else None,
                [[reagent["id"], reagent["count"]] for reagent in recipe["reagents"]],
            ]
    return {
        "reagents": {str(item): names[item] for item in sorted(names)},
        "items": {str(item): rows[item] for item in sorted(rows)},
    }


def main() -> None:
    spells = ability_spells(wago_table("SkillLineAbility", hotfixes=True), CRAFTING_SKILL_LINES)
    write_json(RECIPE_SPELLS_FILE, {"spells": spells})
    print(f"wrote {len(spells)} recipe ids to {RECIPE_SPELLS_FILE}")
    files = crafting_files()
    colors = recipe_colors(spells, [recipe for recipes in files.values() for recipe in recipes])
    write_json(RECIPE_COLORS_FILE, {"colors": colors})
    print(f"wrote {len(colors)} recipe colours to {RECIPE_COLORS_FILE}")
    items = recipe_items(files)
    write_json(RECIPE_ITEMS_FILE, items)
    print(f"wrote {len(items['items'])} recipe items to {RECIPE_ITEMS_FILE}")


if __name__ == "__main__":
    main()
