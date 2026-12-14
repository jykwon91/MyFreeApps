"""A shield's inherent block value, which is not in ItemSparse.

The client reads it from ``gametables/shieldblockregular.txt``, and Forever's copy of that file
exports empty. So, in order:

1. the value Forever's own tooltips show for that item level and quality, read from the items the
   simulator already ships;
2. Classic Era's table, and the item says so. Where Forever's tooltips and that table overlap, they
   agree on most cells and are 1-2 points apart on the rest.
"""
from __future__ import annotations

import csv
import json
from collections.abc import Iterable, Mapping
from pathlib import Path

from scripts.wow_world_map.sources import CACHE_DIR, WAGO_ERA_BRANCH, WAGO_ERA_BUILD, _fetch

SHIELD_BLOCK_FILE_ID = 2200979
QUALITY_COLUMNS = {0: "Poor", 1: "Standard", 2: "Good", 3: "Superior", 4: "Epic", 5: "Legendary"}
ERA_NOTE = "Block value from Classic Era's table: no Forever tooltip shows this item level and quality."
BLOCK_SUFFIX = " Block"

Cell = tuple[int, int]


def observed_block(captures: Iterable[Mapping[str, object]]) -> dict[Cell, int]:
    """``(item level, quality)`` -> block value on Forever's own captured shields."""
    seen: dict[Cell, set[int]] = {}
    for item in captures:
        for effect in item["effects"]:
            text = effect["text"]
            if effect["kind"] == "Stat" and text.endswith(BLOCK_SUFFIX):
                seen.setdefault((item["itemLevel"], item["quality"]), set()).add(int(text[: -len(BLOCK_SUFFIX)]))
    return {cell: values.pop() for cell, values in seen.items() if len(values) == 1}


def read_captures(directory: Path) -> list[dict]:
    """The vendored captured items (the ``forever-{new,changed,same}*.json`` files)."""
    items: list[dict] = []
    for path in sorted(directory.glob("forever-*.json")):
        items.extend(json.loads(path.read_text(encoding="utf-8")).get("items", []))
    return items


def era_block_table() -> dict[int, dict[str, str]]:
    url = (
        f"https://wago.tools/api/casc/{SHIELD_BLOCK_FILE_ID}"
        f"?download&branch={WAGO_ERA_BRANCH}&build={WAGO_ERA_BUILD}"
    )
    path = _fetch(url, CACHE_DIR / WAGO_ERA_BUILD / "shieldblockregular.txt")
    rows = csv.DictReader(path.read_text(encoding="utf-8").splitlines(), delimiter="\t")
    return {int(row["Level"]): row for row in rows}


def block_value(
    item_level: int, quality: int, observed: Mapping[Cell, int], era: Mapping[int, Mapping[str, str]]
) -> tuple[int | None, str | None]:
    """``(block value, note)``; ``(None, None)`` when neither source covers the item."""
    if (item_level, quality) in observed:
        return observed[(item_level, quality)], None
    row, column = era.get(item_level), QUALITY_COLUMNS.get(quality)
    if row is None or column is None:
        return None, None
    return int(float(row[column]) + 0.5), ERA_NOTE
