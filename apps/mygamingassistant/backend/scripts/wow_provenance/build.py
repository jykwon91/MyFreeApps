"""Build ``datasetProvenance.json``: one row per generated dataset, read from the data files themselves.

Run from ``apps/mygamingassistant/backend``::

    python -m scripts.wow_provenance            # rewrite the record
    python -m scripts.wow_provenance --check    # exit 1 when the committed record is stale

Nothing here reads the clock or the network, so the same data always gives the same record: a file's
build and source come from the fields the generators already write, and a check date comes from
``data/verification/*.json`` or ``data/dataRefresh.json``. A dataset whose files name no source is
listed in ``UNDECLARED_SOURCES`` with a reason; ``tests/test_wow_provenance.py`` fails on a dataset
that is neither.
"""
from __future__ import annotations

import argparse
import json
import re
from collections.abc import Iterable
from pathlib import Path
from typing import Any

from scripts.wow_paths import WOW_DATA_DIR

RECORD_NAME = "provenance/datasetProvenance.json"

FOREVER_CLIENT = "Forever client"
BLIZZARD_API = "Blizzard API"
CLASSIC_DB = "Classic db"
CLASSIC_CLIENT = "Classic Era client"
IN_GAME_CAPTURE = "In-game capture"
HAND_WRITTEN = "hand-written"
VERIFICATION = "verification record"
NOT_RECORDED = "not recorded"
SOURCES = (FOREVER_CLIENT, BLIZZARD_API, CLASSIC_DB, CLASSIC_CLIENT, IN_GAME_CAPTURE, HAND_WRITTEN, VERIFICATION)

#: A dataset's "role": what its facts are to a Forever page.
PRIMARY = "primary"
CLASSIC_FALLBACK = "classic fallback"
CLASSIC_COMPARISON = "classic comparison side"

#: Datasets with no ``source`` field of their own: where they come from, and why we say so.
UNDECLARED_SOURCES: dict[str, tuple[str, str]] = {
    "advisor/valuableSpells.json": (HAND_WRITTEN, "the mount spell id each class quest teaches, kept by hand"),
    "character/recipeColors.json": (FOREVER_CLIENT, "written by the professions generator from the client's recipe tables"),
    "character/recipeSpells.json": (FOREVER_CLIENT, "written by the professions generator from the client's recipe tables"),
    "character/reputationGroups.json": (BLIZZARD_API, "faction groups read from the Game Data API"),
    "dungeonQuestsAddon/journalArt.json": (FOREVER_CLIENT, "dungeon journal art ids from the client"),
    "guild/talentTrees.json": (BLIZZARD_API, "talent trees, read from the Game Data API"),
    "professions/crafting/recipeItems.json": (FOREVER_CLIENT, "recipe items from the client's item tables"),
    "changes/items.json": (FOREVER_CLIENT, "item differences between the Forever and Classic Era clients, diffed by the changes generator"),
    "changes/itemsNew.json": (FOREVER_CLIENT, "items new in Forever, diffed against the Classic Era client by the changes generator"),
    "changes/quests.json": (FOREVER_CLIENT, "quest differences between the Forever and Classic Era clients, diffed by the changes generator"),
    "changes/zones.json": (FOREVER_CLIENT, "zone differences between the Forever and Classic Era clients, diffed by the changes generator"),
    "icons/wowIconBuild.json": (FOREVER_CLIENT, "the client build the icon pictures were cut from"),
    "professions/crates/crates.json": (BLIZZARD_API, "crates and their bundles, read from the Game Data API"),
    "professions/writs/writs.json": (BLIZZARD_API, "writs, tiers and quests, read from the Game Data API"),
    "quests/questIndex.json": (FOREVER_CLIENT, "a search index of the client's quests"),
    "raidPrep/raidPrep.json": (
        FOREVER_CLIENT,
        "item facts from the client and the Game Data API; which consumables to list is our advice (backend/data/wow/raid_consumables.json)",
    ),
    "changes/classic/spells.json": (CLASSIC_CLIENT, "the Classic Era side of the spell differences, from the Classic Era client"),
    "changes/classic/talents.json": (CLASSIC_CLIENT, "the Classic Era side of the talent differences, from the Classic Era client"),
    "whatsNew.json": (HAND_WRITTEN, "site news, written by hand or by the daily refresh agent"),
}

#: Checked by hand on 2026-12-14 against wago.tools (the Forever client's tables): each of these answers
#: "not found" on the newest build, while a table that exists (ItemSparse) answers. They are why vendors,
#: trainers and boss loot have no Forever source in the client. Blizzard's Game Data API is a separate check.
FOREVER_TABLE_CHECK: dict[str, Any] = {
    "branch": "wowf",
    "build": "1.60.1.71346",
    "checkedOn": "2026-12-14",
    "tablesNotFound": ["Vendor", "NPCVendor", "TrainerAbility", "JournalEncounter", "JournalEncounterItem", "JournalInstance"],
}
NO_CLIENT_TABLE = "no client table; Game Data API not checked for this dataset"

_BUILD_KEYS = ("clientBuild", "wagoBuild", "build", "apiBuild")
_CLASSIC_DB_COMMIT = re.compile(r"classic-db[@ ]([0-9a-f]{12})")
_CLASSIC_ERA_BUILD = re.compile(r"wow_classic_era (\d+\.\d+\.\d+\.\d+)")
_SHARD = re.compile(r"/\d+\.json$")


def dataset_name(path: str) -> str:
    """A file's dataset: numbered shards (``pages/07.json``) form one dataset with their siblings."""
    return _SHARD.sub("/NN.json", path)


def _read(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def _full_build(value: str, pinned: str) -> str:
    """A bare "71037" is the pinned build's last part: files written before the full form."""
    return pinned if value.isdigit() and pinned.endswith("." + value) else value


def _source_text(source: Any) -> str | None:
    """A file's ``source`` as one line: a string as written, or the fields of the object some generators write."""
    if isinstance(source, str):
        return source
    if isinstance(source, dict):
        if source.get("repo") and source.get("commit"):
            return f"{source['repo']}@{source['commit']}"
        return " ".join(str(v) for v in source.values())
    return None


def _file_facts(document: Any, pinned: str) -> dict[str, Any]:
    if not isinstance(document, dict):
        return {"source": None, "builds": set(), "commits": set(), "classicBuilds": set()}
    source = _source_text(document.get("source"))
    builds = {_full_build(str(document[k]), pinned) for k in _BUILD_KEYS if isinstance(document.get(k), (str, int))}
    if isinstance(document.get("source"), dict) and document["source"].get("build"):
        builds.add(_full_build(str(document["source"]["build"]), pinned))
    commits = set(_CLASSIC_DB_COMMIT.findall(source or ""))
    classic_builds = set(_CLASSIC_ERA_BUILD.findall(source or ""))
    return {"source": source, "builds": builds, "commits": commits, "classicBuilds": classic_builds}


def _kind_of(path: str, source: str | None) -> str | None:
    text = source or ""
    if "/classic/" in f"/{path}":
        return CLASSIC_CLIENT if "Classic Era client" in text and "cmangos" not in text else CLASSIC_DB
    if path.startswith("verification/"):
        return VERIFICATION
    if "Blizzard Game Data API" in text:
        return BLIZZARD_API
    if text.startswith("The WoW Forever client's"):
        return IN_GAME_CAPTURE
    if "classic-db" in text:
        return CLASSIC_DB
    if "wago.tools" in text or "WoW Forever client" in text:
        return FOREVER_CLIENT
    return None


def _role(path: str, kind: str) -> str:
    if kind in (CLASSIC_DB, CLASSIC_CLIENT):
        return CLASSIC_COMPARISON if path.split("/")[0] in {"talents", "changes", "races"} else CLASSIC_FALLBACK
    return PRIMARY


def _verification(data_dir: Path) -> dict[str, dict[str, Any]]:
    """Each ``verification/{key}.json`` by the data file it checks."""
    checks = {
        "items": "items/items.json",
        "otherItems": "items/otherItems.json",
        "vendorItems": "vendors/vendorItems.json",
        "dungeonLootItems": "dungeons/lootItems.json",
        "itemPagePrices": "items/pages/NN.json",
        "raidPrepItems": "raidPrep/raidPrep.json",
    }
    found: dict[str, dict[str, Any]] = {}
    for key, dataset in checks.items():
        manifest = _read(data_dir / "verification" / f"{key}.json")
        found[dataset] = {
            "against": manifest["checkedAgainst"],
            "apiBuild": manifest["apiBuild"],
            "verifiedOn": manifest["verifiedOn"],
            "fields": manifest["fields"],
            "checked": manifest["checked"],
        }
    return found


def _json_files(data_dir: Path) -> Iterable[str]:
    for path in sorted(data_dir.rglob("*.json")):
        relative = path.relative_to(data_dir).as_posix()
        if relative not in (RECORD_NAME, "dataRefresh.json"):
            yield relative


def build_record(data_dir: Path = WOW_DATA_DIR) -> dict[str, Any]:
    refresh = _read(data_dir / "dataRefresh.json")
    pinned = refresh["clientBuild"]
    grouped: dict[str, list[str]] = {}
    for path in _json_files(data_dir):
        grouped.setdefault(dataset_name(path), []).append(path)
    verified = _verification(data_dir)

    datasets = []
    for name, paths in grouped.items():
        facts = [_file_facts(_read(data_dir / p), pinned) for p in paths]
        sources = sorted({f["source"] for f in facts if f["source"]})
        kinds = {k for p, f in zip(paths, facts, strict=True) if (k := _kind_of(p, f["source"]))}
        reason = None
        if name in UNDECLARED_SOURCES:
            kind, reason = UNDECLARED_SOURCES[name]
            kinds = {kind}
        if len(kinds) != 1:
            raise SystemExit(f"{name}: cannot tell where it comes from ({sorted(kinds) or 'no source'}): add it to UNDECLARED_SOURCES")
        kind = kinds.pop()
        builds = sorted({b for f in facts for b in f["builds"]})
        commits = sorted({c for f in facts for c in f["commits"]})
        classic_builds = sorted({b for f in facts for b in f["classicBuilds"]})
        if kind == FOREVER_CLIENT and not builds:
            built_from, basis = pinned, "refresh pin"
        elif kind in (CLASSIC_DB,) and commits:
            built_from, basis = "cmangos classic-db " + commits[0], "file"
        elif kind in (CLASSIC_DB, CLASSIC_CLIENT) and classic_builds:
            built_from, basis = "Classic Era " + classic_builds[0], "file"
        elif kind == CLASSIC_DB:
            built_from, basis = "cmangos classic-db (commit not recorded in the file)", "folder README"
        elif kind == CLASSIC_CLIENT:
            built_from, basis = "Classic Era client (build not recorded in the file)", "folder README"
        elif kind in (BLIZZARD_API, IN_GAME_CAPTURE) and not builds:
            built_from, basis = None, NOT_RECORDED
        elif builds:
            built_from, basis = ", ".join(builds), "file"
        elif kind == HAND_WRITTEN:
            built_from, basis = None, "none"
        else:
            built_from, basis = pinned, "refresh pin"
        row: dict[str, Any] = {
            "name": name,
            "files": len(paths),
            "source": kind,
            "role": _role(name, kind),
            "builtFrom": built_from,
            "builtFromBasis": basis,
            "verifiedAgainst": verified.get(name),
        }
        if row["role"] == CLASSIC_FALLBACK:
            row["foreverSource"] = NO_CLIENT_TABLE
        if reason:
            row["sourceNote"] = reason
        elif basis == NOT_RECORDED:
            row["sourceNote"] = "the generator doesn't write the build it read"
        datasets.append(row)
    return {
        "generatedBy": "python -m scripts.wow_provenance",
        "pinnedClientBuild": pinned,
        "pinnedRefreshedOn": refresh["refreshedOn"],
        "newestKnownClientBuild": refresh["newestKnownBuild"],
        "newestKnownOn": refresh["newestKnownOn"],
        "foreverTableCheck": FOREVER_TABLE_CHECK,
        "datasets": datasets,
    }


def render(record: dict[str, Any]) -> str:
    return json.dumps(record, indent=2, ensure_ascii=False) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Write or check data/provenance/datasetProvenance.json.")
    parser.add_argument("--check", action="store_true", help="exit 1 when the committed record differs")
    args = parser.parse_args()
    target = WOW_DATA_DIR / RECORD_NAME
    text = render(build_record())
    if args.check:
        return 0 if target.exists() and target.read_text(encoding="utf-8") == text else 1
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, encoding="utf-8")
    return 0
