"""Ask wago.tools which client tables the Forever build has, and commit the answer.

Written by ``python -m scripts.wow_refresh check --record`` and ``apply``, so it is never a hand step.
A tag may say "No Forever source" only for a fact whose table was asked for here and isn't in the
client, so the list of tables is the evidence behind every such tag (``scripts.wow_provenance.build``
and the website's tests tie each tag to ``tablesNotFound``). The Game Data API is a separate check
this does not make.
"""
from __future__ import annotations

import http.client
import json
import logging
import time
import urllib.error
import urllib.request
from collections.abc import Collection
from datetime import date
from pathlib import Path

from scripts.retry_wait import retry_wait_seconds
from scripts.unattended import refuse_when_unattended
from scripts.wow_paths import WOW_DATA_DIR

logger = logging.getLogger(__name__)

TABLE_CHECK_NAME = "provenance/foreverTableCheck.json"
USER_AGENT = "MyGamingAssistant provenance check (github.com/jykwon91/MyFreeApps)"
RETRIES = 3
RETRY_WAIT_SECONDS = 5
BODY_LOG_BYTES = 300
RETRYABLE = frozenset({429, 500, 502, 503, 504})
DB2_URL = "https://wago.tools/db2/{table}/csv?build={build}&branch={branch}"

#: Tables whose absence is why a fact has no Forever source: vendors, trainers and boss loot.
EXPECTED_ABSENT = ("Vendor", "NPCVendor", "TrainerAbility", "JournalEncounter", "JournalEncounterItem", "JournalInstance")
#: Tables that exist on the build and back facts the site must not call "no source". ItemSparse proves the endpoint answers.
EXPECTED_PRESENT = (
    "ItemSparse", "SkillLineAbility", "QuestLineXQuest", "CreatureDifficulty", "AreaPOI", "TaxiNodes", "LFGDungeons", "ContentTuning",
)


def table_exists(table: str, build: str, branch: str) -> bool:
    """True when wago serves the table; False on its "Table not found" answer.

    A 429 or 5xx, a dropped connection and a timeout are retried (a 429 waits as long as Retry-After says); anything else is an error.
    """
    request = urllib.request.Request(DB2_URL.format(table=table, build=build, branch=branch), headers={"User-Agent": USER_AGENT})
    for attempt in range(1, RETRIES + 1):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                response.read(1)
                return True
        except urllib.error.HTTPError as error:
            body = error.read(BODY_LOG_BYTES)
            if error.code == 400 and b"not found" in body.lower():
                return False
            logger.warning("wago.tools %s attempt %d: HTTP %d %s", table, attempt, error.code, body.decode("utf-8", "replace"))
            if error.code not in RETRYABLE:
                raise SystemExit(f"{table}: wago.tools answered {error.code}: {body.decode('utf-8', 'replace')}") from error
            if attempt == RETRIES:
                raise SystemExit(f"{table}: wago.tools still answered {error.code} after {RETRIES} tries: {body.decode('utf-8', 'replace')}") from error
            time.sleep(retry_wait_seconds(error.headers.get("Retry-After"), attempt, RETRY_WAIT_SECONDS))
        except (urllib.error.URLError, TimeoutError, ConnectionError, http.client.HTTPException) as error:
            logger.warning("wago.tools %s attempt %d: %s: %s", table, attempt, type(error).__name__, error)
            if attempt == RETRIES:
                raise SystemExit(f"{table}: wago.tools unreachable after {RETRIES} tries: {error}") from error
            time.sleep(retry_wait_seconds(None, attempt, RETRY_WAIT_SECONDS))
    raise AssertionError("unreachable")


def check_tables(build: str, branch: str, on: date) -> dict[str, object]:
    found, missing = [], []
    for table in sorted(set(EXPECTED_ABSENT) | set(EXPECTED_PRESENT)):
        (found if table_exists(table, build, branch) else missing).append(table)
    gone = sorted(set(EXPECTED_PRESENT) - set(found))
    if gone:
        raise SystemExit(f"wago.tools has no {', '.join(gone)} for build {build}: these back facts the site must not call \"no source\", so the answers would mean nothing. If wago.tools or Blizzard removed or renamed it on purpose, a person (never the daily run) edits EXPECTED_PRESENT in scripts/wow_provenance/table_check.py (and the facts that relied on it), then run again")
    return {"branch": branch, "build": build, "checkedOn": on.isoformat(), "tablesNotFound": missing, "tablesFound": found}


def compute_table_check(
    build: str, branch: str, on: date, data_dir: Path = WOW_DATA_DIR, *, accept_changed_tables: Collection[str] = (),
) -> dict[str, object]:
    """Ask wago and return what ``foreverTableCheck.json`` should hold, writing nothing. When the build and every
    answer match the committed file, the committed file is returned, date included: a run with nothing new must leave
    the worktree clean.

    An answer for the committed build that loses a table it found before is refused (a flaky answer must not rewrite the
    evidence behind the tags) unless the table is named in ``accept_changed_tables`` (wago.tools really changed it; a
    person's call, so never in the unattended daily run). A table taken out of the two lists above is not lost: it is
    just no longer asked for."""
    if accept_changed_tables:
        refuse_when_unattended("--accept-changed-tables")
    record = check_tables(build, branch, on)
    target = data_dir / TABLE_CHECK_NAME
    if not target.exists():
        return record
    committed = json.loads(target.read_text(encoding="utf-8"))
    lost = sorted(set(committed["tablesFound"]) & set(record["tablesNotFound"])) if committed["build"] == build else []
    refused = sorted(set(lost) - set(accept_changed_tables))
    if refused:
        raise SystemExit(
            f"{TABLE_CHECK_NAME} is not overwritten: build {build} had {', '.join(refused)} when it was last checked and wago.tools no longer serves them. "
            "If wago.tools really changed its answer for this build, a person (never the daily run) runs "
            f"`python -m scripts.wow_refresh check --record {' '.join(f'--accept-changed-tables {t}' for t in refused)}`."
        )
    if {k: v for k, v in committed.items() if k != "checkedOn"} == {k: v for k, v in record.items() if k != "checkedOn"}:
        return committed
    return record


def render_table_check(record: dict[str, object]) -> str:
    return json.dumps(record, indent=2) + "\n"


def write_table_check(
    build: str, branch: str, on: date, data_dir: Path = WOW_DATA_DIR, *, accept_changed_tables: Collection[str] = (),
) -> dict[str, object]:
    """``compute_table_check``, then write it (untouched when it is the committed answer)."""
    record = compute_table_check(build, branch, on, data_dir, accept_changed_tables=accept_changed_tables)
    target = data_dir / TABLE_CHECK_NAME
    text = render_table_check(record)
    if not target.exists() or target.read_text(encoding="utf-8") != text:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")
    return record
