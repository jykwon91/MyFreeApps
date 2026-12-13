"""The side that can really do a quest: its NPCs', where they all serve one.

The same rule as ``questSideFor`` in the api-client's ``lib/npcs/npcSides.ts``.
Reads committed output only and imports no other generator, so any of them can use it.
"""
from __future__ import annotations

import json
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any

_ONE_SIDE = ("A", "H")


def _only(keys: Iterable[str], npc_sides: Mapping[str, str]) -> str | None:
    """The side every one of ``keys`` serves, if it is one side."""
    sides = {npc_sides.get(k) for k in keys}
    side = sides.pop() if len(sides) == 1 else None
    return side if side in _ONE_SIDE else None


def quest_npc_sides(docs: Iterable[Mapping[str, Any]], npc_file: Mapping[str, Any]) -> dict[int, str]:
    """Quest id -> ``A`` / ``H`` where the NPCs narrow the quest's own side."""
    npc_sides = {
        f"{kind}:{entry}": side
        for kind in ("npc", "object")
        for side, entries in npc_file[kind].items()
        for entry in entries
    }
    out: dict[int, str] = {}
    for doc in docs:
        cols, giver_cols = doc["questColumns"], doc["giverColumns"]
        for qid, row in doc["quests"].items():
            givers = [f"{g[giver_cols.index('kind')]}:{g[giver_cols.index('id')]}" for g in row[cols.index("givers")]]
            side = _only(givers, npc_sides)
            if side is None and row[cols.index("side")] == "N":
                side = _only(row[cols.index("enders")], npc_sides)
            if side is not None:
                out[int(qid)] = side
    return out


def load_quest_npc_sides(quest_dir: Path, npc_sides_path: Path) -> dict[int, str]:
    """``quest_npc_sides`` over the committed quest shards and ``npcSides.json``."""
    docs = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(quest_dir.glob("[0-9]*.json"))]
    return quest_npc_sides(docs, json.loads(npc_sides_path.read_text(encoding="utf-8")))
