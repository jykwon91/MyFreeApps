"""Ask wago.tools which client tables the Forever build has, and commit the answer.

Written by ``python -m scripts.wow_refresh check --record`` and ``apply``, so it is never a hand step.
A tag may say "No Forever source" only for a fact whose table was asked for here and isn't in the
client, so the list of tables is the evidence behind every such tag (``scripts.wow_provenance.build``
and the website's tests tie each tag to ``tablesNotFound``). The Game Data API is a separate check
this does not make.
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

from scripts.wow_paths import WOW_DATA_DIR

TABLE_CHECK_NAME = "provenance/foreverTableCheck.json"
USER_AGENT = "MyGamingAssistant provenance check (github.com/jykwon91/MyFreeApps)"
RETRIES = 3
RETRY_WAIT_SECONDS = 5
RETRYABLE = frozenset({429, 500, 502, 503, 504})
DB2_URL = "https://wago.tools/db2/{table}/csv?build={build}&branch={branch}"

#: Tables whose absence is why a fact has no Forever source: vendors, trainers and boss loot.
EXPECTED_ABSENT = ("Vendor", "NPCVendor", "TrainerAbility", "JournalEncounter", "JournalEncounterItem", "JournalInstance")
#: Tables that exist on the build and back facts the site must not call "no source". ItemSparse proves the endpoint answers.
EXPECTED_PRESENT = (
    "ItemSparse", "SkillLineAbility", "QuestLineXQuest", "CreatureDifficulty", "AreaPOI", "TaxiNodes", "LFGDungeons", "ContentTuning",
)


def table_exists(table: str, build: str, branch: str) -> bool:
    """True when wago serves the table; False on its "Table not found" answer. A 429 or 5xx is retried, anything else is an error."""
    request = urllib.request.Request(DB2_URL.format(table=table, build=build, branch=branch), headers={"User-Agent": USER_AGENT})
    for attempt in range(1, RETRIES + 1):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                response.read(1)
                return True
        except urllib.error.HTTPError as error:
            if error.code == 400 and b"not found" in error.read().lower():
                return False
            if error.code in RETRYABLE and attempt < RETRIES:
                time.sleep(RETRY_WAIT_SECONDS * attempt)
                continue
            raise SystemExit(f"{table}: wago.tools answered {error.code}") from error
    raise AssertionError("unreachable")


def check_tables(build: str, branch: str, on: date) -> dict[str, object]:
    found, missing = [], []
    for table in sorted(set(EXPECTED_ABSENT) | set(EXPECTED_PRESENT)):
        (found if table_exists(table, build, branch) else missing).append(table)
    if "ItemSparse" not in found:
        raise SystemExit("wago.tools has no ItemSparse for this build: the answers below would mean nothing")
    return {"branch": branch, "build": build, "checkedOn": on.isoformat(), "tablesNotFound": missing, "tablesFound": found}


def write_table_check(build: str, branch: str, on: date, data_dir: Path = WOW_DATA_DIR) -> dict[str, object]:
    """Ask wago and write the answer. When the build and every answer match the committed file, that file is kept
    as it is, date included: a run with nothing new must leave the worktree clean."""
    target = data_dir / TABLE_CHECK_NAME
    record = check_tables(build, branch, on)
    if target.exists():
        committed = json.loads(target.read_text(encoding="utf-8"))
        if {k: v for k, v in committed.items() if k != "checkedOn"} == {k: v for k, v in record.items() if k != "checkedOn"}:
            return committed
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    return record
