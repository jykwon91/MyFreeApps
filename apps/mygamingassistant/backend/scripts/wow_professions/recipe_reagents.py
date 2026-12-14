"""Record Forever's recipe reagents as wago.tools serves them with server hotfixes: what the crafting data is checked against.

    python -m scripts.wow_professions.recipe_reagents

Writes ``backend/data/wow/recipe_reagents.json``: every row of the Forever client's
``SpellReagents`` table with the server hotfixes wago.tools has collected applied
(``useHotfixes=1``) for the pinned build, the URL it came from and when it was
fetched. Each spell keeps every slot that names an item, count 0 included, as the
table has it (the data leaves a count-0 slot out: ``reagents.needed``). Forever
changes some recipes only by hotfix (Major Mana Potion: 2 Dreamfoil, 1 Icecap,
1 Crystal Vial, where the client file still says 3 / 2 / 1), so the plain file is
never the evidence.

It always downloads the table again, so ``fetchedAt`` is true, and replaces the
cached copy: the Professions build that runs after it in ``wow_refresh`` reads
the same rows. ``tests/test_wow_recipe_reagents.py`` fails when a committed
recipe's reagents differ from this file, or when the file is for another build
than the pinned one.
"""
from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

from scripts.wow_professions.reagents import spell_reagent_slots
from scripts.wow_world_map.sources import WAGO_BRANCH, WAGO_BUILD, wago_table, wago_table_url

BACKEND_DIR = Path(__file__).resolve().parents[2]
RECIPE_REAGENTS_FILE = BACKEND_DIR / "data" / "wow" / "recipe_reagents.json"
TABLE = "SpellReagents"


def evidence_header(fetched_at: datetime) -> dict[str, object]:
    """Where the rows came from and when."""
    return {
        "table": TABLE,
        "branch": WAGO_BRANCH,
        "clientBuild": WAGO_BUILD,
        "hotfixes": True,
        "url": wago_table_url(TABLE, branch=WAGO_BRANCH, build=WAGO_BUILD, hotfixes=True),
        "fetchedAt": fetched_at.astimezone(UTC).isoformat(timespec="seconds"),
        "attribution": "Game data © Blizzard Entertainment, via wago.tools.",
    }


def write_evidence(path: Path, header: dict[str, object], reagents: dict[int, list[tuple[int, int]]]) -> None:
    """The header, then ``spells``: spell id -> [[item, count], ...], one spell per line so a refresh diff names the recipes that changed."""
    head = ",\n".join(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in header.items())
    rows = ",\n".join(
        f"{json.dumps(str(spell))}:{json.dumps([list(pair) for pair in pairs], separators=(',', ':'))}"
        for spell, pairs in sorted(reagents.items())
    )
    path.write_text(f"{{\n{head},\n\"spells\": {{\n{rows}\n}}\n}}\n", encoding="utf-8")


def main() -> None:
    fetched_at = datetime.now(UTC)
    rows = wago_table(TABLE, branch=WAGO_BRANCH, build=WAGO_BUILD, hotfixes=True, fresh=True)
    write_evidence(RECIPE_REAGENTS_FILE, evidence_header(fetched_at), spell_reagent_slots(rows))
    print(f"{len(rows):,} {TABLE} rows ({WAGO_BRANCH} {WAGO_BUILD}, hotfixes) -> {RECIPE_REAGENTS_FILE}")


if __name__ == "__main__":
    main()
