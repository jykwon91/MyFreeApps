"""The item facts each generated file shows, in one shape.

Field names are shared by every source and match ``api_facts.py``:
``name``, ``quality``, ``slot``, ``itemLevel``, ``requiredLevel``, ``armor``,
``weapon`` ([min, max, speed]), ``stats``, ``price`` (what a vendor asks, in
copper) and ``reputation`` ([faction, standing name] or null).
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

from scripts.wow_gear.build import REPUTATION_RANKS
from scripts.wow_verify.claim_source import Claims, ClaimSource


def _file(path: str):
    return lambda data_dir: [data_dir / path]


def _item_page_shards(data_dir: Path) -> list[Path]:
    # The numbered shards only: ``classic/`` beside them is cmangos data, never claimed to be Forever's.
    return sorted((data_dir / "items" / "pages").glob("[0-9]*.json"))


def vendor_claims(documents: list[dict[str, Any]]) -> Claims:
    out: Claims = {}
    for document in documents:
        standings = document["standings"]
        for item_id, (price, faction, standing) in document["items"].items():
            out[int(item_id)] = {
                "price": price,
                "reputation": [faction, standings[standing]] if faction else None,
            }
    return out


def _row_claims(columns: list[str], row: list[Any]) -> dict[str, Any]:
    at = dict(zip(columns, row, strict=True))
    fields = ("name", "quality", "slot", "itemLevel", "requiredLevel", "armor", "weapon", "stats")
    claim = {field: at[field] for field in fields}
    # A caster weapon's damage can't be worked out from the client, so the site shows none.
    if at["damageUnknown"]:
        del claim["weapon"]
    return claim


def item_claims(documents: list[dict[str, Any]]) -> Claims:
    return {
        row[0]: _row_claims(document["columns"], row)
        for document in documents
        for row in document["items"]
    }


def item_page_claims(documents: list[dict[str, Any]]) -> Claims:
    """The item pages add the vendor price; their item rows repeat ``items.json``'s."""
    return {
        int(item_id): {"price": fact["buy"]}
        for document in documents
        for item_id, fact in document["facts"].items()
        if "buy" in fact
    }


def other_item_claims(documents: list[dict[str, Any]]) -> Claims:
    out: Claims = {}
    for document in documents:
        for item_id, item in document["items"].items():
            claim = {field: item[field] for field in ("name", "quality", "slot", "armor", "requiredLevel")}
            faction, rank = item["faction"], item["rank"]
            if faction and rank in REPUTATION_RANKS:
                claim["reputation"] = [faction, rank]
            if item["buyPrice"] is not None:
                claim["price"] = item["buyPrice"]
            out[int(item_id)] = claim
    return out


def loot_item_claims(documents: list[dict[str, Any]]) -> Claims:
    return {
        int(item_id): {"name": name, "slot": slot}
        for document in documents
        for item_id, (name, slot, _item_type) in document["items"].items()
    }


def raid_prep_claims(documents: list[dict[str, Any]]) -> Claims:
    """The names of the raid consumables; the page shows no other item fact from its own file."""
    return {
        int(item_id): {"name": item["name"]}
        for document in documents
        for item_id, item in document["items"].items()
    }


SOURCES: tuple[ClaimSource, ...] = (
    ClaimSource("vendorItems", _file("vendors/vendorItems.json"), vendor_claims),
    ClaimSource("items", _file("items/items.json"), item_claims),
    ClaimSource("itemPagePrices", _item_page_shards, item_page_claims),
    ClaimSource("otherItems", _file("items/otherItems.json"), other_item_claims),
    ClaimSource("dungeonLootItems", _file("dungeons/lootItems.json"), loot_item_claims),
    ClaimSource("raidPrepItems", _file("raidPrep/raidPrep.json"), raid_prep_claims),
)
