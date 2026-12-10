"""Writes the Tier 0 (Dungeon Set 1) sets MGA Dungeon Quests marks.

Piece ids and set names are the Forever client's ``ItemSet`` rows; each piece's name, slot and binding come from
its ``Item`` / ``ItemSparse`` rows (hotfixes and the operator's client cache on top). The client doesn't say
which class a dungeon set is for (its pieces have no class restriction), so ``TIER_ZERO_SETS`` does: each
class's Dungeon Set 1 and the Dungeon Set 2 rows that replace it. A replaced piece is matched by slot, and an
upgrade is any item a Set 2 row lists or that names that row (``set_pieces``).

Run from apps/mygamingassistant/backend:
  python -m scripts.wow_dungeons.tier_zero [--hotfix-cache PATH]
"""
from __future__ import annotations

import argparse
import json
from collections.abc import Mapping
from pathlib import Path

from scripts.wow_items.forever_items import Row, hotfix_cache_path, load_forever_tables
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_world_map.sources import wago_table

OUT = WOW_DATA_DIR / "dungeonQuestsAddon" / "tierZeroSets.json"
# class: (its Tier 0 ItemSet, the Tier 0.5 ItemSets that upgrade it — Classic's ids and Forever's own).
TIER_ZERO_SETS: Mapping[str, tuple[int, tuple[int, ...]]] = {
    "druid": (185, (513, 1667)),
    "hunter": (186, (515, 1669)),
    "mage": (181, (517, 1671)),
    "paladin": (188, (516, 1673)),
    "priest": (182, (514, 1675)),
    "rogue": (184, (512, 1676)),
    "shaman": (187, (519, 1679)),
    "warlock": (183, (518, 1681)),
    "warrior": (189, (511, 1778)),
}
# Item.InventoryType -> the slot a set piece fills, in the order they're listed (20 is a robe).
SLOT_BY_INVENTORY_TYPE: Mapping[int, str] = {
    1: "Head", 3: "Shoulder", 5: "Chest", 20: "Chest", 9: "Wrist", 10: "Hands", 6: "Waist", 7: "Legs", 8: "Feet",
}
SLOT_ORDER = ("Head", "Shoulder", "Chest", "Wrist", "Hands", "Waist", "Legs", "Feet")
BIND_ON_EQUIP = "2"
MAX_SET_ITEMS = 17


def set_item_ids(row: Row) -> list[int]:
    ids = (int(row.get(f"ItemID_{i}") or 0) for i in range(MAX_SET_ITEMS))
    return [item_id for item_id in ids if item_id]


def piece_slot(item_id: int, items: Mapping[int, Row]) -> str:
    return SLOT_BY_INVENTORY_TYPE[int(items[item_id]["InventoryType"])]


def set_pieces(set_id: int, item_sets: Mapping[int, Row], sparse: Mapping[int, Row]) -> list[int]:
    """The set row's items, plus every item that names the set itself.

    A Forever set row lists one id per slot, but the pieces players are given can be other items that only point
    at the set (``ItemSparse.ItemSet``).
    """
    tagged = {item_id for item_id, row in sparse.items() if int(row.get("ItemSet") or 0) == set_id}
    return sorted(tagged | set(set_item_ids(item_sets[set_id])))


def build_set(
    wow_class: str, item_sets: Mapping[int, Row], items: Mapping[int, Row], sparse: Mapping[int, Row]
) -> dict[str, object]:
    set_id, upgrade_ids = TIER_ZERO_SETS[wow_class]
    upgrades: dict[str, list[int]] = {slot: [] for slot in SLOT_ORDER}
    for upgrade_id in upgrade_ids:
        for item_id in set_pieces(upgrade_id, item_sets, sparse):
            upgrades[piece_slot(item_id, items)].append(item_id)
    pieces = [
        {
            "id": item_id,
            "name": sparse[item_id]["Display_lang"],
            "slot": piece_slot(item_id, items),
            "bindOnEquip": str(sparse[item_id]["Bonding"]) == BIND_ON_EQUIP,
            "upgrades": sorted(upgrades[piece_slot(item_id, items)]),
        }
        for item_id in set_item_ids(item_sets[set_id])
    ]
    pieces.sort(key=lambda p: SLOT_ORDER.index(str(p["slot"])))
    if [p["slot"] for p in pieces] != list(SLOT_ORDER):
        raise ValueError(f"ItemSet {set_id} doesn't fill the eight Tier 0 slots once each")
    return {
        "class": wow_class,
        "name": item_sets[set_id]["Name_lang"],
        "upgradeName": item_sets[upgrade_ids[0]]["Name_lang"],
        "pieces": pieces,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hotfix-cache", type=Path, default=None)
    args = parser.parse_args()
    forever = load_forever_tables(hotfix_cache_path(args.hotfix_cache), ("Item", "ItemSparse"))
    # The client's hotfix cache carries no ItemSet records, so these are wago.tools' rows.
    item_sets = {int(row["ID"]): row for row in wago_table("ItemSet", hotfixes=True)}
    sets = [build_set(c, item_sets, forever.rows["Item"], forever.rows["ItemSparse"]) for c in TIER_ZERO_SETS]
    payload = {"source": forever.source(), "sets": sets}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {len(sets)} sets to {OUT}")


if __name__ == "__main__":
    main()
