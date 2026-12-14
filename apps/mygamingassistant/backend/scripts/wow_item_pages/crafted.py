"""Rewrite only the item pages' crafted-by facts, from the committed crafting JSON.

    python -m scripts.wow_item_pages.crafted

For a Professions-only regeneration on a machine without the Forever client's
hotfix cache: ``scripts.wow_item_pages.build`` needs that cache for the items'
bind type and vendor price, but the recipes that make an item come only from
``data/professions/crafting/*.json`` (``facts.crafted_by``). This keeps each
committed Forever shard's item rows and bind / price facts as they are and
recomputes ``crafted`` exactly as the full build does, so the two never disagree.
A full ``wow_item_pages.build`` writes the same crafted facts.
"""
from __future__ import annotations

import json
from typing import Any

from scripts.wow_item_pages.build import (
    CRAFTING_DIR,
    CRAFTING_PROFESSIONS,
    ITEMS_PATH,
    PAGES_DIR,
    forever_shard_header,
    write_forever_shard,
)
from scripts.wow_item_pages.facts import crafted_by
from scripts.wow_item_pages.shards import SHARD_COUNT, forever_shard

def recrafted_shard(shard: dict[str, Any], crafted: dict[int, list[list[Any]]]) -> dict[str, Any]:
    """The shard with its crafted facts replaced by ``crafted`` (bind and price kept)."""
    rows = {int(row[0]): row for row in shard["items"]}
    facts = {
        int(item): {k: v for k, v in fact.items() if k != "crafted"}
        for item, fact in shard["facts"].items()
    }
    return forever_shard(shard["shard"], list(rows), rows, facts, crafted)


def main() -> None:
    items_doc = json.loads(ITEMS_PATH.read_text(encoding="utf-8"))
    wanted = {int(row[0]) for row in items_doc["items"]}
    crafting = {stem: json.loads((CRAFTING_DIR / f"{stem}.json").read_text(encoding="utf-8")) for stem in CRAFTING_PROFESSIONS}
    crafted = crafted_by(crafting, wanted)
    header = forever_shard_header(items_doc)
    for shard_no in range(SHARD_COUNT):
        path = PAGES_DIR / f"{shard_no:02d}.json"
        shard = json.loads(path.read_text(encoding="utf-8"))
        write_forever_shard(path, header, recrafted_shard(shard, crafted))
    print(f"{len(crafted):,} crafted items -> {PAGES_DIR}")


if __name__ == "__main__":
    main()
