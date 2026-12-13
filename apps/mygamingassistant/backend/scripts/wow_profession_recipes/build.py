"""Every recipe WoW Forever's API lists for each profession (the Advisor page's missing recipes).

Usage (from ``apps/mygamingassistant/backend``)::

    python -m scripts.wow_profession_recipes.build

Reads each profession's skill tiers (``static-forever-us``; needs
``BLIZZARD_CLIENT_ID`` / ``_SECRET``) and writes
``api-client/src/wow/data/advisor/professionRecipes.json``: the recipe ids and
names per skill line. These are the ids the character API lists as known.

Game data © Blizzard Entertainment.
"""
from __future__ import annotations

from typing import Any, Protocol

from scripts.wow_gear.build import write_json
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_talents.blizzard_api import BlizzardStatic, blizzard_credentials, namespace_build

OUTPUT_FILE = WOW_DATA_DIR / "advisor" / "professionRecipes.json"
# First Aid, Blacksmithing, Leatherworking, Alchemy, Cooking, Tailoring, Engineering, Enchanting.
SKILL_LINES = (129, 164, 165, 171, 185, 197, 202, 333)


class GameData(Protocol):
    def get(self, url: str) -> dict[str, Any]: ...


def profession_recipes(api: GameData, skill_line: int) -> list[list[Any]]:
    """``[[recipe id, name], ...]`` over every skill tier, by id."""
    found: dict[int, str] = {}
    for tier in api.get(f"/data/wow/profession/{skill_line}").get("skill_tiers") or []:
        page = api.get(f"/data/wow/profession/{skill_line}/skill-tier/{int(tier['id'])}")
        for category in page.get("categories") or []:
            for recipe in category.get("recipes") or []:
                found[int(recipe["id"])] = recipe["name"]
    return [[recipe_id, found[recipe_id]] for recipe_id in sorted(found)]


def main() -> None:
    with BlizzardStatic(*blizzard_credentials()) as api:
        build = namespace_build(api.get("/data/wow/profession/index")["_links"]["self"]["href"])
        professions = {str(line): profession_recipes(api, line) for line in SKILL_LINES}
    empty = [line for line, recipes in professions.items() if not recipes]
    if empty:
        raise SystemExit(f"Blizzard's API lists no recipes for skill lines {empty} — refusing to write.")
    write_json(OUTPUT_FILE, {
        "source": "Blizzard Game Data API (static-forever-us): profession skill tiers. Game data (c) Blizzard Entertainment.",
        "build": build,
        "professions": professions,
    })
    print(f"{sum(map(len, professions.values()))} recipes (build {build}) -> {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
