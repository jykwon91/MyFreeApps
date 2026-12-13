"""Build the list of profession crafts that have a cooldown, for the Advisor page and the professions addon.

    python -m scripts.wow_professions.cooldowns      # after wow_professions.build

Writes ``api-client/src/wow/data/advisor/cooldownCrafts.json``: every generated
recipe whose cooldown is an hour or more (Mooncloth, the transmutes), plus the
profession items that make something on a cooldown (Salt Shaker). The cooldown
is the Forever client's ``SpellCooldowns`` with its hotfixes (or the item's own,
from ``ItemEffect``); recipes sharing a ``SpellCategories`` category share it.
Game data © Blizzard Entertainment. Never hand-edit the JSON; re-run this.
"""
from __future__ import annotations

import argparse
import json
from collections.abc import Iterable, Mapping

from scripts.wow_items.forever_items import hotfix_cache_path, load_forever_tables
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_professions.build import load_spell_focus
from scripts.wow_world_map.build import write_json
from scripts.wow_world_map.sources import WAGO_BRANCH, WAGO_BUILD, wago_table

#: Shorter cooldowns (a few seconds or minutes) don't hold back how much you can make.
MIN_COOLDOWN_MS = 3_600_000
CREATE_ITEM = 24
CRAFTING_DIR = WOW_DATA_DIR / "professions" / "crafting"
OUTPUT = WOW_DATA_DIR / "advisor" / "cooldownCrafts.json"
#: SkillLine id -> the profession key the site uses.
PROFESSION_KEYS = {
    129: "firstaid", 164: "blacksmithing", 165: "leatherworking", 171: "alchemy",
    197: "tailoring", 202: "engineering", 333: "enchanting",
}


def _int(value: object) -> int:
    return int(value or 0)


def long_cooldowns(rows: Iterable[Mapping[str, object]]) -> dict[int, int]:
    """Spell -> its cooldown in ms, for spells with one of ``MIN_COOLDOWN_MS`` or more."""
    out: dict[int, int] = {}
    for row in rows:
        ms = max(_int(row["RecoveryTime"]), _int(row["CategoryRecoveryTime"]))
        if ms >= MIN_COOLDOWN_MS:
            out[_int(row["SpellID"])] = ms
    return out


def recipe_crafts(files: Mapping[str, dict], cooldowns: Mapping[int, int]) -> list[dict]:
    """One row per generated recipe on a cooldown that makes an item. ``files`` = profession key -> its file."""
    out = []
    for profession, data in sorted(files.items()):
        for recipe in data.get("recipes", []):
            ms = cooldowns.get(recipe["spell"])
            if ms is None or "creates" not in recipe:
                continue
            out.append({
                "spell": recipe["spell"],
                "profession": profession,
                "name": recipe["name"],
                "skill": recipe["learn"].get("skill"),
                "cooldownMs": ms,
                "item": None,
                "reagents": recipe["reagents"],
                "creates": {k: recipe["creates"][k] for k in ("id", "name", "count")},
            })
    return out


def item_crafts(
    links: Iterable[Mapping[str, object]],
    effects: Mapping[int, Mapping[str, object]],
    items: Mapping[int, Mapping[str, object]],
    cooldowns: Mapping[int, int],
    created: Mapping[int, int],
    reagents: Mapping[int, list[tuple[int, int]]],
    recipe_spells: frozenset[int],
) -> list[dict]:
    """Profession items whose use makes something on a cooldown. Recipe items (their spell is a recipe) are left out."""
    out = []
    for link in links:
        effect = effects.get(_int(link["ItemEffectID"]))
        item = items.get(_int(link["ItemID"]))
        if effect is None or item is None:
            continue
        profession = PROFESSION_KEYS.get(_int(item.get("RequiredSkill")))
        spell = _int(effect["SpellID"])
        product = items.get(created.get(spell, 0))
        if profession is None or product is None or spell in recipe_spells:
            continue
        own = max(_int(effect.get("CoolDownMSec")), _int(effect.get("CategoryCoolDownMSec")))
        ms = max(own, cooldowns.get(spell, 0))
        if ms < MIN_COOLDOWN_MS:
            continue
        out.append({
            "spell": spell,
            "profession": profession,
            "name": str(item["Display_lang"]),
            "skill": _int(item.get("RequiredSkillRank")) or None,
            "cooldownMs": ms,
            "item": {"id": _int(link["ItemID"]), "name": str(item["Display_lang"])},
            "reagents": [
                {"id": reagent, "name": str(items[reagent]["Display_lang"]), "count": count}
                for reagent, count in reagents.get(spell, [])
                if reagent in items
            ],
            "creates": {"id": created[spell], "name": str(product["Display_lang"]), "count": 1},
        })
    return sorted(out, key=lambda row: row["spell"])


def with_shared_cooldowns(crafts: list[dict], categories: Mapping[int, int]) -> list[dict]:
    """``shared`` = the category id when two or more listed crafts are on one cooldown (the transmutes), else None."""
    counts: dict[int, int] = {}
    for craft in crafts:
        category = categories.get(craft["spell"], 0)
        counts[category] = counts.get(category, 0) + 1
    return [
        {**craft, "shared": categories[craft["spell"]] if categories.get(craft["spell"]) and counts[categories[craft["spell"]]] > 1 else None}
        for craft in crafts
    ]


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the WoW Forever cooldown crafts.")
    parser.add_argument("--hotfix-cache", help="the client's DBCache.bin (default: the operator's install)")
    args = parser.parse_args()
    kw = {"branch": WAGO_BRANCH, "build": WAGO_BUILD}
    tables = load_forever_tables(hotfix_cache_path(args.hotfix_cache), ["SpellCooldowns"])
    cooldowns = long_cooldowns(tables.table("SpellCooldowns"))

    files = {}
    for path in sorted(CRAFTING_DIR.glob("*.json")):
        files[path.stem] = json.loads(path.read_text(encoding="utf-8"))
    recipe_spells = frozenset(r["spell"] for data in files.values() for r in data.get("recipes", []))
    crafts = recipe_crafts(files, cooldowns)

    items = {_int(r["ID"]): r for r in wago_table("ItemSparse", **kw)}
    created = {
        _int(r["SpellID"]): _int(r["EffectItemType"])
        for r in wago_table("SpellEffect", **kw)
        if _int(r["Effect"]) == CREATE_ITEM and _int(r["EffectItemType"])
    }
    reagents = {
        _int(r["SpellID"]): [
            (_int(r[f"Reagent_{i}"]), _int(r[f"ReagentCount_{i}"])) for i in range(8) if _int(r[f"Reagent_{i}"]) > 0
        ]
        for r in wago_table("SpellReagents", **kw)
    }
    effects = {_int(r["ID"]): r for r in wago_table("ItemEffect", **kw)}
    crafts += item_crafts(
        wago_table("ItemXItemEffect", **kw), effects, items, cooldowns, created, reagents, recipe_spells,
    )

    categories = {_int(r["SpellID"]): _int(r["Category"]) for r in wago_table("SpellCategories", **kw)}
    crafts = with_shared_cooldowns(crafts, categories)
    focus = load_spell_focus({c["spell"] for c in crafts})
    crafts = [{**craft, "focus": focus.get(craft["spell"])} for craft in crafts]

    write_json(OUTPUT, {"source": tables.source(), "crafts": crafts})
    print(f"{len(crafts)} cooldown crafts -> {OUTPUT}")


if __name__ == "__main__":
    main()
