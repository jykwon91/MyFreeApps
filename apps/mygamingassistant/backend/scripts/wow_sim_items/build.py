"""Build the simulator's item data from the Forever client.

Usage (from ``apps/mygamingassistant/backend``)::

    python -m scripts.wow_sim_items.build [--hotfix-cache <DBCache.bin>]

Writes ``sim/data/clientItems.json``: every item a level-60 character could wear in an engine slot,
any quality, with its stats worded as the engine reads them, its effect and set bonus lines in the
client's own words, and why a sim must refuse it where an input is missing. The captured items the
simulator ships with win over these (``sim/README.md``). Also writes ``sim/data/clientEnchants.json``: every
permanent enchant by the name the armory shows, its effects worded the same way (``enchants.py``). The numbers come from the same formulas as
``items.json`` (``scripts/wow_items``). Item data from the WoW Forever client via wago.tools.
Game data © Blizzard Entertainment. Never hand-edit the output.
"""
from __future__ import annotations

import argparse
from collections import Counter

from scripts.wow_food.consumables import CONSUMABLE_TABLES, load_consumable_tables
from scripts.wow_gear.loot import as_int
from scripts.wow_items.build import ATTRIBUTION, load_subclass_names, load_tables, random_suffix_ids, write_rows
from scripts.wow_items.forever_items import hotfix_cache_path, load_forever_tables
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_reputation.reward_items import item_effect_rows
from scripts.wow_sim_items.describe import fill_aura_options, fill_radii
from scripts.wow_sim_items.effects import item_effects, set_bonuses
from scripts.wow_sim_items.enchant_fits import enchant_fits
from scripts.wow_sim_items.enchants import ENCHANT_COLUMNS, enchant_records
from scripts.wow_sim_items.records import COLUMNS, Context, build_record, is_candidate
from scripts.wow_sim_items.shield_block import era_block_table, observed_block, read_captures
from scripts.wow_world_map.sources import WAGO_BUILD, cmangos_dump, wago_table
from scripts.wow_world_map.sql_dump import read_dump

SIM_DIR = WOW_DATA_DIR.parents[3] / "sim"
CAPTURE_DIR = SIM_DIR / "vendor" / "simforever" / "src" / "data" / "items"
OUT_PATH = SIM_DIR / "data" / "clientItems.json"
ENCHANTS_PATH = SIM_DIR / "data" / "clientEnchants.json"
TABLES = (*CONSUMABLE_TABLES, "SpellCooldowns", "SpellAuraOptions", "SpellRadius")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the simulator's item data.")
    parser.add_argument("--hotfix-cache", help="the Forever client's Cache/ADB/enUS/DBCache.bin")
    forever = load_forever_tables(hotfix_cache_path(parser.parse_args().hotfix_cache), TABLES)
    book = load_consumable_tables(forever).book
    fill_aura_options(book, forever.table("SpellAuraOptions"))
    fill_radii(book, forever.table("SpellEffect"), forever.table("SpellRadius"))
    cooldowns = {
        as_int(r["SpellID"]): max(as_int(r["RecoveryTime"]), as_int(r["CategoryRecoveryTime"]))
        for r in forever.table("SpellCooldowns") if as_int(r["DifficultyID"]) == 0
    }
    effect_rows = item_effect_rows(forever.table("ItemXItemEffect"), forever.rows["ItemEffect"])
    set_names = {as_int(r["ID"]): r["Name_lang"] for r in wago_table("ItemSet", hotfixes=True)}
    bonuses, set_notes = set_bonuses(wago_table("ItemSetSpell", hotfixes=True), book)
    classic = read_dump(cmangos_dump(), {"item_template"})["item_template"]
    context = Context(
        budget=load_tables(),
        subclass_names=load_subclass_names(),
        observed_block=observed_block(read_captures(CAPTURE_DIR)),
        era_block=era_block_table(),
        suffix_ids=frozenset(random_suffix_ids()),
        classic_ids=frozenset(int(r["entry"]) for r in classic),
    )

    items = forever.rows["Item"]
    records = []
    for item_id, sparse in sorted(forever.rows["ItemSparse"].items()):
        item = items.get(item_id)
        if item is None or not is_candidate(sparse):
            continue
        lines, notes = item_effects(effect_rows.get(item_id, []), book, cooldowns)
        set_id = as_int(sparse.get("ItemSet"))
        if set_id and set_id not in set_names:
            notes.append(f"Item set {set_id} isn't in the client's set table.")
            set_id = 0
        records.append(build_record(sparse, item, lines, notes + set_notes.get(set_id, []), set_id, context))

    used = {r[COLUMNS.index("set")] for r in records} - {0}
    sets = {str(i): {"name": set_names[i], "bonuses": bonuses.get(i, [])} for i in sorted(used)}
    write_rows(OUT_PATH, {
        "source": forever.source(),
        "clientBuild": WAGO_BUILD,
        "attribution": ATTRIBUTION,
        "sets": sets,
        "columns": COLUMNS,
    }, "items", records)
    reasons = Counter(m.split(" (")[0][:60] for r in records for m in r[COLUMNS.index("missing")])
    refused = sum(1 for r in records if r[COLUMNS.index("missing")])
    print(f"{len(records):,} items, {len(sets)} sets, {refused:,} with a missing input -> {OUT_PATH}")
    for reason, n in reasons.most_common(15):
        print(f"  {n:,}  {reason}")

    fits = enchant_fits(wago_table("SpellEffect", hotfixes=True), wago_table("SpellEquippedItems", hotfixes=True))
    enchants = enchant_records(wago_table("SpellItemEnchantment", hotfixes=True), book, fits)
    write_rows(ENCHANTS_PATH, {
        "source": forever.source(),
        "clientBuild": WAGO_BUILD,
        "attribution": ATTRIBUTION,
        "columns": ENCHANT_COLUMNS,
    }, "enchants", enchants)
    print(f"{len(enchants):,} permanent enchants -> {ENCHANTS_PATH}")


if __name__ == "__main__":
    main()
