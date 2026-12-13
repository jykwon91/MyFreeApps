"""Build the WoW Forever "Reputation rewards" page data (``/wow-forever/reputation``).

Usage (from ``apps/mygamingassistant/backend``)::

    python -m scripts.wow_reputation.rewards_build --hotfix-cache "<Forever>/_forever_/Cache/ADB/enUS/DBCache.bin"

Run after the World Map and Professions generators: it reads their committed
output (``classicQuests.json``, the crafting JSON).

Writes two files, kept apart because their licences differ:

* ``data/reputation/reputationRewards.json`` — from the Forever client (wago.tools +
  the client hotfix cache): every item that asks for a faction standing, with
  its faction, standing, item class, class / race limits, vendor price, bind,
  required profession and the recipe it teaches; each faction's name and the
  side that may earn it (Blizzard's Game Data API, ``faction_sides.py``; needs
  ``BLIZZARD_CLIENT_ID`` / ``BLIZZARD_CLIENT_SECRET`` in ``backend/.env``). A
  faction's side is also the side of its items.
* ``data/reputation/classic/reputationRewardSources.json`` — cmangos classic-db
  (GPL-3.0, LICENSE + README next to it): the vendors and quests that give each
  item, Classic reputation items the Forever client doesn't have at all, and how
  each faction's standing was earned in Classic (quests, kills).

Game data © Blizzard Entertainment. Never hand-edit the output.
"""
from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path
from typing import Any

from scripts.wow_food.build import CLASSIC_LICENSE
from scripts.wow_food.recipe_sources import VENDOR_COLUMNS, territory_of
from scripts.wow_gear.build import write_json
from scripts.wow_gear.loot import as_int
from scripts.wow_items.forever_items import hotfix_cache_path, load_forever_item_tables
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_talents.blizzard_api import BlizzardStatic, blizzard_credentials
from scripts.wow_reputation.rewards import (
    EARN_INSTANCE_COLUMNS,
    EARN_KILL_COLUMNS,
    EARN_QUEST_COLUMNS,
    ITEM_COLUMNS,
    REPUTATION_RANKS,
    classic_rewards,
    dropped_reputation,
    earn_kills,
    earn_quests,
    earn_summary,
    forever_rewards,
    recipe_index,
)
from scripts.wow_reputation.classic_sources import ReputationSources
from scripts.wow_reputation.faction_sides import faction_sides, lock_to_faction
from scripts.wow_world_map.map_art import WorldMapArt
from scripts.wow_world_map.services import CLASSIC_CONTINENTS
from scripts.wow_world_map.sources import CMANGOS_COMMIT, WAGO_BUILD, cmangos_dump, wago_table
from scripts.wow_world_map.sql_dump import read_dump
from scripts.wow_world_map.zones import load_zones

DATA_DIR = WOW_DATA_DIR / "reputation"
REWARDS_PATH = DATA_DIR / "reputationRewards.json"
CLASSIC_DIR = DATA_DIR / "classic"
SOURCES_PATH = CLASSIC_DIR / "reputationRewardSources.json"
CRAFTING_DIR = WOW_DATA_DIR / "professions" / "crafting"
WORLD_MAP_CLASSIC = WOW_DATA_DIR / "worldMap" / "classic"

ATTRIBUTION = "Item and faction data from the WoW Forever client via wago.tools. Game data © Blizzard Entertainment."
QUEST_COLUMNS = ["id", "title", "level", "side"]

CLASSIC_README = """# Reputation rewards — Classic sources

`reputationRewardSources.json` says where each reputation reward was sold or
given in Classic (vendors with their place, quest rewards), lists the Classic
reputation items no WoW Forever client has shown (`items`, same columns as the
Forever file), and how each faction's standing was earned in Classic: the
quests that give it (`quest_template` `RewRepFaction*`) and the creatures whose
kill gives it up to a standing (`creature_onkill_reputation`).

Derived from [cmangos classic-db](https://github.com/cmangos/classic-db) at
commit `{commit}` (`item_template`, `npc_vendor`, `npc_vendor_template`,
`creature_template`, `creature`, `quest_template`, `creature_onkill_reputation`),
licensed GPL-3.0 — see `LICENSE`. No cmangos code is used. Written by
`python -m scripts.wow_reputation.rewards_build`; never hand-edit.
"""


def _load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def _write_rows(path: Path, doc: dict[str, Any]) -> None:
    """One item row per line, so a refresh diff names the items that changed."""
    path.parent.mkdir(parents=True, exist_ok=True)
    parts = []
    for key, value in doc.items():
        if key == "items":
            body = ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in value)
            parts.append(f'"items":[\n{body}\n]')
        else:
            parts.append(f"{json.dumps(key)}:{json.dumps(value, ensure_ascii=False, separators=(',', ':'))}")
    path.write_text("{" + ",\n".join(parts) + "}\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the WoW Forever reputation rewards data.")
    parser.add_argument("--hotfix-cache", help="the Forever client's Cache/ADB/enUS/DBCache.bin")
    cache_path = hotfix_cache_path(parser.parse_args().hotfix_cache)

    forever = load_forever_item_tables(cache_path)
    faction_rows = {as_int(r["ID"]): r for r in wago_table("Faction") if r.get("Name_lang")}
    crafting = {p.stem: _load_json(p) for p in sorted(CRAFTING_DIR.glob("*.json"))}
    recipes = recipe_index(crafting)
    rewards = forever_rewards(forever.sparse, forever.item, set(faction_rows), recipes)

    tables = read_dump(cmangos_dump(), {"item_template", "quest_template", "creature_onkill_reputation", "creature"})
    forever_ids = {as_int(r["ID"]) for r in forever.sparse}
    classic_items = classic_rewards(tables["item_template"], forever_ids, recipes)
    dropped = dropped_reputation(tables["item_template"], {r[0] for r in rewards}, forever_ids)

    used_factions = {r[3] for r in rewards} | {r[3] for r in classic_items}
    unknown = used_factions - set(faction_rows)
    if unknown:
        raise SystemExit(f"items name factions the Forever client doesn't have: {sorted(unknown)}")
    with BlizzardStatic(*blizzard_credentials()) as api:
        sides = faction_sides(api, faction_rows, used_factions)
    factions = {str(f): [faction_rows[f]["Name_lang"], sides[f]] for f in sorted(used_factions)}
    rewards = lock_to_faction(rewards, sides)
    classic_items = lock_to_faction(classic_items, sides)

    _write_rows(REWARDS_PATH, {
        "source": forever.source,
        "clientBuild": WAGO_BUILD,
        "attribution": ATTRIBUTION,
        "ranks": list(REPUTATION_RANKS),
        "columns": ITEM_COLUMNS,
        "factions": factions,
        "droppedReputation": len(dropped),
        "items": rewards,
    })

    zone_entries, zone_bounds = load_zones()
    zone_names = {z.ui_map_id: z.name for z in zone_bounds}
    print("Reading cmangos vendors and creatures...")
    map_names = {as_int(r["ID"]): str(r["MapName_lang"]) for r in wago_table("Map")}
    instance_of = {
        as_int(c["id"]): map_names.get(as_int(c["map"]), "")
        for c in tables["creature"] if as_int(c["map"]) not in CLASSIC_CONTINENTS
    }
    classic = ReputationSources(zone_bounds, WorldMapArt(), instance_of)
    quest_doc = _load_json(WORLD_MAP_CLASSIC / "classicQuests.json")
    listed = {row[0]: row for row in quest_doc["quests"]}
    vendors: dict[str, list[list[object]]] = {}
    quests: dict[str, list[list[Any]]] = {}
    for row in [*rewards, *classic_items]:
        item_id = row[0]
        sold = classic.reputation_vendors(item_id)
        if sold:
            vendors[str(item_id)] = sold
        given = [[q, listed[q][1], listed[q][3], listed[q][4]] for q in classic.quests(item_id) if q in listed]
        if given:
            quests[str(item_id)] = given

    kills, instances = earn_kills(tables["creature_onkill_reputation"], classic.kill_target, used_factions)
    earn = earn_summary(earn_quests(tables["quest_template"], listed, used_factions), kills, instances)
    shown_zones = {int(str(v[3])) for rows in vendors.values() for v in rows if v[3] is not None}
    shown_zones |= {k[7] for e in earn.values() for k in e["kills"]}
    write_json(SOURCES_PATH, {
        "source": {"repo": "cmangos/classic-db", "commit": CMANGOS_COMMIT, "license": "GPL-3.0-or-later"},
        "vendorColumns": VENDOR_COLUMNS,
        "questColumns": QUEST_COLUMNS,
        "earnQuestColumns": EARN_QUEST_COLUMNS,
        "earnKillColumns": EARN_KILL_COLUMNS,
        "earnInstanceColumns": EARN_INSTANCE_COLUMNS,
        "zones": {str(z): zone_names[z] for z in sorted(shown_zones) if z in zone_names},
        "territory": territory_of(shown_zones, zone_entries),
        "items": classic_items,
        "vendors": {k: vendors[k] for k in sorted(vendors, key=int)},
        "quests": {k: quests[k] for k in sorted(quests, key=int)},
        "earn": earn,
    })
    shutil.copyfile(CLASSIC_LICENSE, CLASSIC_DIR / "LICENSE")
    (CLASSIC_DIR / "README.md").write_text(CLASSIC_README.format(commit=CMANGOS_COMMIT), encoding="utf-8")
    print(
        f"wrote {len(rewards):,} Forever rewards ({len(factions)} factions), {len(classic_items):,} Classic-only, "
        f"{len(vendors):,} with a Classic vendor, {len(quests):,} with a Classic quest; "
        f"{len(dropped):,} Classic reputation items Forever sells without one"
    )


if __name__ == "__main__":
    main()
