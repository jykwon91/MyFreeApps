"""Which quests have a page: the named rows of the Quests index (an unnamed one has no page)."""
from __future__ import annotations

import json

from scripts.wow_paths import WOW_DATA_DIR

QUEST_INDEX_PATH = WOW_DATA_DIR / "quests" / "questIndex.json"


def quest_page_ids() -> set[int]:
    """Quest ids the Forever client lists by name."""
    index = json.loads(QUEST_INDEX_PATH.read_text(encoding="utf-8"))
    name = index["columns"].index("name")
    return {int(row[0]) for row in index["quests"] if row[name]}
