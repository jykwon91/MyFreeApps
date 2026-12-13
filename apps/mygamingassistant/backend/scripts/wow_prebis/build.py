"""Check the Classic quests behind gear against WoW Forever's own data (the Pre-raid BiS page's tags).

    python -m scripts.wow_prebis.build

The Classic data says which quests reward an item and what comes before them.
This asks Blizzard's Game Data API (``static-forever-us``) about each of those
quests (needs BLIZZARD_CLIENT_ID / _SECRET) and writes
``api-client/src/wow/data/preBis/foreverQuests.json``: the item ids Forever
lists as that quest's rewards, or the quest id under ``notListed`` when the API
has no such quest. The API publishes no quest givers, places or chain order,
and no drop, vendor, recipe-source or flight data, so those stay Classic.

Run after scripts.wow_quests.build and scripts.wow_item_pages.build.
"""
from __future__ import annotations

import json
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any, Protocol

from scripts.wow_gear.build import write_json
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_talents.blizzard_api import BlizzardStatic, blizzard_credentials, namespace_build

OUTPUT_FILE = WOW_DATA_DIR / "preBis" / "foreverQuests.json"
ITEM_PAGE_SHARDS = WOW_DATA_DIR / "items" / "pages" / "classic"
QUEST_SHARDS = WOW_DATA_DIR / "quests" / "classic"


class GameData(Protocol):
    def find(self, path: str) -> dict[str, Any] | None: ...


def _shards(folder: Path) -> list[dict[str, Any]]:
    return [json.loads(f.read_text(encoding="utf-8")) for f in sorted(folder.glob("[0-9]*.json"))]


def wanted_quests(item_shards: Iterable[Mapping[str, Any]], quest_shards: Iterable[Mapping[str, Any]]) -> list[int]:
    """Every quest the item pages name as a reward, and every quest in its chain."""
    rewarding = {int(q) for shard in item_shards for q in shard["quests"]}
    chains: dict[int, list[int]] = {}
    for shard in quest_shards:
        at = shard["questColumns"].index("chain")
        chains.update({int(quest_id): [int(q) for q in row[at]] for quest_id, row in shard["quests"].items()})
    return sorted(rewarding | {step for quest_id in rewarding for step in chains.get(quest_id, [])})


def reward_items(quest: Mapping[str, Any]) -> list[int]:
    """The item ids of a quest's guaranteed and pick-one rewards."""
    items = (quest.get("rewards") or {}).get("items") or {}
    entries = [*(items.get("items") or []), *(items.get("choice_of") or [])]
    return sorted({int(entry["item"]["id"]) for entry in entries})


def check_quests(api: GameData, quest_ids: Iterable[int]) -> tuple[dict[str, list[int]], list[int]]:
    """(reward item ids of each quest the API has, the ids it doesn't have)."""
    listed: dict[str, list[int]] = {}
    missing: list[int] = []
    for quest_id in quest_ids:
        quest = api.find(f"/data/wow/quest/{quest_id}")
        if quest is None:
            missing.append(quest_id)
        else:
            listed[str(quest_id)] = reward_items(quest)
    return listed, missing


def main() -> None:
    quest_ids = wanted_quests(_shards(ITEM_PAGE_SHARDS), _shards(QUEST_SHARDS))
    with BlizzardStatic(*blizzard_credentials()) as api:
        build = namespace_build(api.get("/data/wow/quest/area/index")["_links"]["self"]["href"])
        listed, missing = check_quests(api, quest_ids)
    if not listed:
        raise SystemExit("Blizzard's API lists none of the quests — refusing to write an empty check.")
    write_json(OUTPUT_FILE, {
        "source": "Blizzard Game Data API (static-forever-us): quests. Game data (c) Blizzard Entertainment.",
        "build": build,
        "quests": listed,
        "notListed": missing,
    })
    print(f"checked {len(quest_ids)} quests: {len(listed)} listed, {len(missing)} not (build {build}) -> {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
