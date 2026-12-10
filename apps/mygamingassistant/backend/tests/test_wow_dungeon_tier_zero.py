"""The Tier 0 sets generator for MGA Dungeon Quests."""
import json

import pytest

from scripts.wow_dungeons.tier_zero import OUT, SLOT_ORDER, TIER_ZERO_SETS, build_set

# InventoryType per slot, out of listing order, with the robe's own type (20) for the chest.
INVENTORY_TYPES = {"Feet": 8, "Head": 1, "Chest": 20, "Shoulder": 3, "Wrist": 9, "Hands": 10, "Waist": 6, "Legs": 7}


def _set_row(name: str, ids: list[int]) -> dict[str, object]:
    return {"Name_lang": name, **{f"ItemID_{i}": item_id for i, item_id in enumerate(ids)}, "ItemID_8": "0"}


def _tables(slots: dict[str, int]) -> tuple[dict, dict, dict]:
    own = {100 + i: slot for i, slot in enumerate(slots)}
    upgraded = {200 + i: slot for i, slot in enumerate(INVENTORY_TYPES)}
    forever = {300 + i: slot for i, slot in enumerate(INVENTORY_TYPES)}
    sets = {183: _set_row("Own", list(own)), 518: _set_row("Upgrade", list(upgraded)), 1681: _set_row("Upgrade", list(forever))}
    items = {i: {"InventoryType": str(INVENTORY_TYPES[slot])} for i, slot in {**own, **upgraded, **forever}.items()}
    sparse = {i: {"Display_lang": f"{slot} piece", "Bonding": "2" if slot == "Waist" else "1"} for i, slot in own.items()}
    return sets, items, sparse


def test_a_set_lists_its_pieces_in_slot_order_with_binding_and_upgrades_by_slot() -> None:
    built = build_set("warlock", *_tables(INVENTORY_TYPES))
    assert (built["class"], built["name"], built["upgradeName"]) == ("warlock", "Own", "Upgrade")
    pieces = built["pieces"]
    assert [p["slot"] for p in pieces] == list(SLOT_ORDER)
    assert [p["name"] for p in pieces if p["bindOnEquip"]] == ["Waist piece"]
    # Head is the second row of each upgrade set.
    assert pieces[0]["upgrades"] == [201, 301]


def test_an_item_that_only_names_the_upgrade_set_counts_as_its_slots_upgrade() -> None:
    sets, items, sparse = _tables(INVENTORY_TYPES)
    # Listed by no set row, as the Forever pieces players are given are.
    items[400] = {"InventoryType": str(INVENTORY_TYPES["Head"])}
    sparse[400] = {"Display_lang": "Head upgrade", "ItemSet": "1681"}
    head = build_set("warlock", sets, items, sparse)["pieces"][0]
    assert head["upgrades"] == [201, 301, 400]


def test_a_set_that_does_not_fill_all_eight_slots_is_refused() -> None:
    short = {slot: kind for slot, kind in INVENTORY_TYPES.items() if slot != "Legs"}
    with pytest.raises(ValueError, match="eight Tier 0 slots"):
        build_set("warlock", *_tables(short))


def test_the_committed_data_has_every_class_with_eight_pieces_and_upgrades() -> None:
    sets = json.loads(OUT.read_text(encoding="utf-8"))["sets"]
    assert [s["class"] for s in sets] == list(TIER_ZERO_SETS)
    for built in sets:
        assert [p["slot"] for p in built["pieces"]] == list(SLOT_ORDER), built["class"]
        assert all(p["upgrades"] for p in built["pieces"]), built["class"]
    mage = next(s for s in sets if s["class"] == "mage")
    # Sorcerer's Crown as characters wear it: only the item itself names its set.
    assert 226935 in mage["pieces"][0]["upgrades"]
    warlock = next(s for s in sets if s["class"] == "warlock")
    assert warlock["name"] == "Dreadmist Raiment"
    assert sorted(p["id"] for p in warlock["pieces"]) == list(range(16698, 16706))
