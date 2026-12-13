"""Which side each quest giver and turn-in NPC serves, for every page that names one.

Usage (from ``apps/mygamingassistant/backend``)::

    python -m scripts.wow_npc_sides.build

Run it after ``scripts.wow_quests.build`` or ``scripts.wow_dungeons.build``:
it reads the NPCs and objects their committed output names, and takes each
one's side from its cmangos ``Faction`` (a FactionTemplate id) and Blizzard's
Classic ``FactionTemplate`` table (see ``scripts/wow_world_map/factions.py``).
These are Classic facts: Forever may differ, and a quest or NPC new in Forever
has no entry. Never a guess from a name.

Writes ``data/npcs/classic/npcSides.json``:

* ``npc`` / ``object`` — ids under ``A``, ``H`` or ``N`` (no side shuts them
  out: both, or hostile to both until a reputation changes that). Kept as id
  lists so the file stays small: the pages load it with their quest data.
* ``stepGivers`` — quest id -> ``[[name, side], ...]`` for the quests whose
  first listed giver doesn't serve every side that can start them, so a quest
  line never names the other side's NPC.

Never hand-edit the output.
"""
from __future__ import annotations

import json
from typing import Any

from scripts.wow_dungeons.build import QUESTS_PATH as DUNGEON_QUESTS_PATH
from scripts.wow_gear.build import write_json
from scripts.wow_item_pages.loot_chances import as_int
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_quests.build import CLASSIC_DIR
from scripts.wow_world_map.factions import ALLIANCE, HORDE, FactionTemplate
from scripts.wow_world_map.quests import _giver_faction
from scripts.wow_world_map.sources import CMANGOS_COMMIT, cmangos_dump, wago_table
from scripts.wow_world_map.sql_dump import read_dump

OUTPUT_PATH = WOW_DATA_DIR / "npcs" / "classic" / "npcSides.json"
# (cmangos table, id column, faction column) per kind of target key.
TEMPLATE_TABLES = {
    "npc": ("creature_template", "Entry", "Faction"),
    "object": ("gameobject_template", "entry", "faction"),
}


def quest_docs() -> list[dict[str, Any]]:
    paths = [*sorted(CLASSIC_DIR.glob("[0-9]*.json")), DUNGEON_QUESTS_PATH]
    return [json.loads(p.read_text(encoding="utf-8")) for p in paths]


def named_keys(docs: list[dict[str, Any]]) -> set[str]:
    """Every NPC and object some quest names as its giver or ender."""
    keys: set[str] = set()
    for doc in docs:
        cols, giver_cols = doc["questColumns"], doc["giverColumns"]
        for row in doc["quests"].values():
            keys |= {f"{g[giver_cols.index('kind')]}:{g[giver_cols.index('id')]}" for g in row[cols.index("givers")]}
            keys |= set(row[cols.index("enders")])
    return {k for k in keys if k.split(":")[0] in TEMPLATE_TABLES}


def step_givers(docs: list[dict[str, Any]], sides: dict[str, str]) -> dict[str, list[list[str]]]:
    """Quest id -> ``[[name, side]]``, one per side that can start it, where the first giver isn't enough."""
    out: dict[str, list[list[str]]] = {}
    for doc in docs:
        cols, giver_cols = doc["questColumns"], doc["giverColumns"]
        for qid, row in doc["quests"].items():
            givers = row[cols.index("givers")]
            quest_side = row[cols.index("side")]
            wanted = [s for s in (ALLIANCE, HORDE) if quest_side in ("N", s)]
            picks: list[list[str]] = []
            for side in wanted:
                for g in givers:
                    key = f"{g[giver_cols.index('kind')]}:{g[giver_cols.index('id')]}"
                    # No entry (an item) or "": nothing says this side can't use it.
                    if sides.get(key, "") in ("", "N", side):
                        pick = [str(g[giver_cols.index("name")]), side]
                        picks.append(pick)
                        break
            if picks and any(name != givers[0][giver_cols.index("name")] for name, _ in picks):
                out[qid] = picks
    return dict(sorted(out.items(), key=lambda item: int(item[0])))


def by_side(sides: dict[str, str]) -> dict[str, dict[str, list[int]]]:
    """``{"npc": {"A": [ids], "H": [...], "N": [...]}, "object": {...}}``."""
    out: dict[str, dict[str, list[int]]] = {kind: {"A": [], "H": [], "N": []} for kind in TEMPLATE_TABLES}
    for key, side in sides.items():
        kind, entry = key.split(":")
        out[kind][side or "N"].append(int(entry))
    return {kind: {side: sorted(ids) for side, ids in groups.items()} for kind, groups in out.items()}


def main() -> None:
    docs = quest_docs()
    keys = named_keys(docs)
    tables = read_dump(cmangos_dump(), {table for table, _, _ in TEMPLATE_TABLES.values()})
    reactions = {int(r["ID"]): FactionTemplate.from_csv_row(r) for r in wago_table("FactionTemplate")}
    sides: dict[str, str] = {}
    for kind, (table, id_column, faction_column) in TEMPLATE_TABLES.items():
        for row in tables[table]:
            key = f"{kind}:{as_int(row[id_column])}"
            if key in keys:
                sides[key] = _giver_faction(as_int(row[faction_column]), reactions) or ""
    missing = sorted(keys - set(sides))
    if missing:
        raise SystemExit(f"no cmangos template for {missing[:10]} (+{max(0, len(missing) - 10)} more)")
    write_json(OUTPUT_PATH, {
        "source": {"repo": "cmangos/classic-db", "commit": CMANGOS_COMMIT, "license": "GPL-3.0-or-later"},
        **by_side(sides),
        "stepGivers": step_givers(docs, sides),
    })
    print(f"wrote {OUTPUT_PATH.name}: {len(sides)} NPCs and objects")


if __name__ == "__main__":
    main()
