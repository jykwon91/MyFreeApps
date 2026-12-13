"""Every quest WoW Forever's API says gives a piece of gear (the Advisor page's quest suggestions).

Usage (from ``apps/mygamingassistant/backend``)::

    python -m scripts.wow_quest_rewards.build

Walks Blizzard's quest areas, categories and types (``static-forever-us``; needs
``BLIZZARD_CLIENT_ID`` / ``_SECRET``), reads every quest they list and writes
``api-client/src/wow/data/advisor/questRewards.json``: the quests whose rewards
include an item in our gear list, with their requirements. The API publishes no
quest givers, places or chain order.

Run after scripts.wow_items.build. Game data © Blizzard Entertainment.
"""
from __future__ import annotations

import json
from collections.abc import Iterable, Mapping
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Protocol

from scripts.wow_gear.build import write_json
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_talents.blizzard_api import (
    BlizzardServerError,
    BlizzardStatic,
    blizzard_credentials,
    namespace_build,
)

OUTPUT_FILE = WOW_DATA_DIR / "advisor" / "questRewards.json"
ITEMS_FILE = WOW_DATA_DIR / "items" / "items.json"
INDEXES = (("area", "areas"), ("category", "categories"), ("type", "types"))
# Well under Blizzard's 100 requests a second.
WORKERS = 6
# Blizzard answers 500 for the odd quest. More than this share of them means the API is down.
UNREADABLE_SHARE_MAX = 0.02


class GameData(Protocol):
    def get(self, url: str) -> dict[str, Any]: ...

    def find(self, path: str) -> dict[str, Any] | None: ...


def quest_ids(api: GameData) -> list[int]:
    """Every quest id any area, category or type lists."""
    ids: set[int] = set()
    with ThreadPoolExecutor(WORKERS) as pool:
        for kind, key in INDEXES:
            entries = api.get(f"/data/wow/quest/{kind}/index").get(key) or []
            pages = pool.map(lambda e, k=kind: api.find(f"/data/wow/quest/{k}/{int(e['id'])}"), entries)
            for page in pages:
                ids.update(int(q["id"]) for q in (page or {}).get("quests") or [])
    return sorted(ids)


def _items(entries: Iterable[Mapping[str, Any]], gear: frozenset[int]) -> list[int]:
    return sorted({int(e["item"]["id"]) for e in entries} & gear)


def quest_entry(quest: Mapping[str, Any], gear: frozenset[int]) -> dict[str, Any] | None:
    """One quest as the page reads it, or None when it gives no gear."""
    rewards = (quest.get("rewards") or {}).get("items") or {}
    items = _items(rewards.get("items") or [], gear)
    choices = _items(rewards.get("choice_of") or [], gear)
    title = quest.get("title")
    if not (items or choices) or not title:
        return None
    needs = quest.get("requirements") or {}
    reputations: dict[int, dict[str, Any]] = {}
    for entry in needs.get("reputations") or []:
        faction = entry["faction"]
        band = reputations.setdefault(int(faction["id"]), {"id": int(faction["id"]), "name": faction["name"], "min": None, "max": None})
        band["min"] = entry.get("min_reputation", band["min"])
        band["max"] = entry.get("max_reputation", band["max"])
    return {
        "id": int(quest["id"]),
        "title": title,
        "minLevel": needs.get("min_character_level"),
        "faction": ((needs.get("faction") or {}).get("type") or "").lower() or None,
        "classes": sorted(c["name"].lower() for c in needs.get("classes") or []),
        "reputations": [reputations[f] for f in sorted(reputations)],
        "type": (quest.get("type") or {}).get("name"),
        "items": items,
        "choices": choices,
    }


def read_quests(api: GameData, ids: list[int]) -> tuple[list[dict[str, Any]], list[int]]:
    """(the quests the API answered for, the ids it failed on with a server error)."""

    def read(quest_id: int) -> tuple[int, dict[str, Any] | None, bool]:
        try:
            return quest_id, api.find(f"/data/wow/quest/{quest_id}"), False
        except BlizzardServerError:
            return quest_id, None, True

    with ThreadPoolExecutor(WORKERS) as pool:
        answers = list(pool.map(read, ids))
    unreadable = [quest_id for quest_id, _, failed in answers if failed]
    if len(unreadable) > len(ids) * UNREADABLE_SHARE_MAX:
        raise SystemExit(f"Blizzard's API failed on {len(unreadable)} of {len(ids)} quests — refusing to write a partial file.")
    return [quest for _, quest, _ in answers if quest], unreadable


def gear_ids() -> frozenset[int]:
    doc = json.loads(ITEMS_FILE.read_text(encoding="utf-8"))
    at = doc["columns"].index("id")
    return frozenset(int(row[at]) for row in doc["items"])


def main() -> None:
    gear = gear_ids()
    with BlizzardStatic(*blizzard_credentials()) as api:
        build = namespace_build(api.get("/data/wow/quest/area/index")["_links"]["self"]["href"])
        ids = quest_ids(api)
        quests, unreadable = read_quests(api, ids)
    entries = [e for q in quests if (e := quest_entry(q, gear))]
    if not entries:
        raise SystemExit("Blizzard's API lists no quest with gear — refusing to write an empty file.")
    write_json(OUTPUT_FILE, {
        "source": "Blizzard Game Data API (static-forever-us): quests. Game data (c) Blizzard Entertainment.",
        "build": build,
        "quests": sorted(entries, key=lambda e: e["id"]),
        # Quests Blizzard's API failed to give: their rewards are unknown.
        "unreadable": unreadable,
    })
    print(f"read {len(ids)} quests, {len(entries)} give gear, {len(unreadable)} unreadable (build {build}) -> {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
