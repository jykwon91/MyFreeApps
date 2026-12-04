"""Build the tooltips of the reputation rewards the item list leaves out.

Usage (from ``apps/mygamingassistant/backend``)::

    python -m scripts.wow_reputation.reward_items_build --hotfix-cache "<Forever>/_forever_/Cache/ADB/enUS/DBCache.bin"

Run after the Items and reputation rewards generators: it reads their committed output
(``items.json``, ``reputationRewards.json``). Writes ``data/items/otherItems.json``
(``reward_items.py`` says what goes in it). Item data from the WoW Forever client via
wago.tools. Game data © Blizzard Entertainment. Never hand-edit the output.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from scripts.wow_food.consumables import CONSUMABLE_TABLES, load_consumable_tables
from scripts.wow_gear.loot import as_int
from scripts.wow_items.build import load_tables
from scripts.wow_items.forever_items import hotfix_cache_path, load_forever_tables
from scripts.wow_items.formula import armor_value
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_reputation.reward_items import item_effect_rows, other_items
from scripts.wow_reputation.rewards_build import ATTRIBUTION, REWARDS_PATH
from scripts.wow_world_map.sources import WAGO_BUILD, wago_table

ITEMS_PATH = WOW_DATA_DIR / "items" / "items.json"
OUT_PATH = WOW_DATA_DIR / "items" / "otherItems.json"
TABLES = (*CONSUMABLE_TABLES, "SpellCooldowns")


def write_items(path: Path, header: dict[str, object], items: dict[str, dict[str, object]]) -> None:
    """One item per line, so a refresh diff names the items that changed."""
    def dumps(value: object) -> str:
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

    rows = ",\n".join(f"{dumps(k)}:{dumps(v)}" for k, v in items.items())
    path.write_text(f'{dumps(header)[:-1]},"items":{{\n{rows}\n}}}}\n', encoding="utf-8", newline="\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the tooltips of reputation rewards outside the item list.")
    parser.add_argument("--hotfix-cache", help="the Forever client's Cache/ADB/enUS/DBCache.bin")
    forever = load_forever_tables(hotfix_cache_path(parser.parse_args().hotfix_cache), TABLES)
    tables = load_consumable_tables(forever)
    budget = load_tables()
    rewards = json.loads(REWARDS_PATH.read_text(encoding="utf-8"))
    listed = {row[0] for row in json.loads(ITEMS_PATH.read_text(encoding="utf-8"))["items"]}
    cooldowns = {
        as_int(r["SpellID"]): max(as_int(r["RecoveryTime"]), as_int(r["CategoryRecoveryTime"]))
        for r in forever.table("SpellCooldowns") if as_int(r["DifficultyID"]) == 0
    }
    skill_names = {as_int(r["ID"]): r["DisplayName_lang"] for r in wago_table("SkillLine")}
    items = other_items(
        rewards["items"], rewards["columns"], rewards["factions"], listed, tables.sparse,
        item_effect_rows(forever.table("ItemXItemEffect"), forever.rows["ItemEffect"]),
        tables.book, cooldowns,
        lambda item_id: armor_value(tables.sparse[item_id], tables.item[item_id], budget) or 0,
        skill_names,
    )
    write_items(OUT_PATH, {"source": forever.source(), "clientBuild": WAGO_BUILD, "attribution": ATTRIBUTION}, items)
    silent = sum(1 for i in items.values() if not i["effects"] and not i["description"])
    hidden = sum(1 for i in items.values() if i["hiddenEffects"])
    print(f"{len(items):,} items ({silent} with no effect or flavor text, {hidden} with an effect left out) -> {OUT_PATH}")


if __name__ == "__main__":
    main()
