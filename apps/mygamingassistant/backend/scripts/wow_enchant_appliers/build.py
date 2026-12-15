"""Build the armor enchants that aren't Enchanting recipes, for the guild's Help each other tab.

Usage (from ``apps/mygamingassistant/backend``)::

    python -m scripts.wow_enchant_appliers.build [--hotfix-cache <DBCache.bin>]

Writes ``data/guild/enchantAppliers.json``: Leatherworking armor kits, and the head, leg and shoulder
enchants that quests and quartermasters hand out. What each does and what applies it come from
``sim/data/clientEnchants.json`` and the Forever client; turn-ins, reputation and level from the cmangos
Classic dump. An enchant with no item in the client, or no source here, is listed under ``excluded`` with
why. Game data © Blizzard Entertainment. Never hand-edit the output.
"""
from __future__ import annotations

import argparse
import json
from collections.abc import Iterable, Mapping
from typing import Any

from scripts.wow_enchant_appliers.records import Data, build_appliers
from scripts.wow_items.build import ATTRIBUTION
from scripts.wow_items.forever_items import hotfix_cache_path, load_forever_tables
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_reputation.reward_items import item_effect_rows
from scripts.wow_world_map.sources import CMANGOS_COMMIT, WAGO_BUILD, cmangos_dump, wago_table
from scripts.wow_world_map.sql_dump import read_dump

OUT_PATH = WOW_DATA_DIR / "guild" / "enchantAppliers.json"
ENCHANTS_PATH = WOW_DATA_DIR.parents[3] / "sim" / "data" / "clientEnchants.json"
CRAFTING_DIR = WOW_DATA_DIR / "professions" / "crafting"
DUMP_TABLES = {"item_template", "quest_template", "npc_vendor", "npc_vendor_template", "creature_template", "creature_questrelation"}


def _recipes(profession: str) -> list[dict[str, Any]]:
    return json.loads((CRAFTING_DIR / f"{profession}.json").read_text(encoding="utf-8"))["recipes"]


def _rows(records: Iterable[Mapping[str, Any]]) -> str:
    return ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in records)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the non-Enchanting armor enchants.")
    parser.add_argument("--hotfix-cache", help="the Forever client's Cache/ADB/enUS/DBCache.bin")
    cache_path = hotfix_cache_path(parser.parse_args().hotfix_cache)
    forever = load_forever_tables(cache_path, ("ItemSparse", "ItemEffect", "ItemXItemEffect"))
    enchants = json.loads(ENCHANTS_PATH.read_text(encoding="utf-8"))
    data = Data(
        enchants=[dict(zip(enchants["columns"], row)) for row in enchants["enchants"]],
        item_level_min={
            int(r["ID"]): int(r["ItemLevelMin"]) for r in wago_table("SpellItemEnchantment", hotfixes=True)
        },
        sparse=forever.rows["ItemSparse"],
        item_effects=item_effect_rows(forever.table("ItemXItemEffect"), forever.rows["ItemEffect"]),
        enchanting_spells=frozenset(r["spell"] for r in _recipes("enchanting")),
        kit_recipes={r["creates"]["id"]: r["spell"] for r in _recipes("leatherworking") if r.get("creates")},
        dump=read_dump(cmangos_dump(), DUMP_TABLES),
    )
    appliers, excluded = build_appliers(data)
    header = {
        # Names both sources: the data sources page lists this file as a Classic fallback for its quest and vendor facts.
        "source": f"{forever.source()}; quest and vendor facts from cmangos classic-db@{CMANGOS_COMMIT[:12]}",
        "clientBuild": WAGO_BUILD,
        "cmangosCommit": CMANGOS_COMMIT,
        "attribution": f"{ATTRIBUTION} Quest and vendor data: cmangos classic-db (GPL-3.0).",
    }
    head = json.dumps(header, ensure_ascii=False, separators=(",", ":"))[:-1]
    OUT_PATH.write_text(
        f'{head},"appliers":[\n{_rows(appliers)}\n],"excluded":[\n{_rows(excluded)}\n]}}\n', encoding="utf-8"
    )
    print(f"{len(appliers)} enchant appliers, {len(excluded)} left out -> {OUT_PATH}")


if __name__ == "__main__":
    main()
