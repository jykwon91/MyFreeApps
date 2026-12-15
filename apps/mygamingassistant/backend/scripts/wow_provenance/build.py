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

from scripts.unattended import refuse_when_unattended
from scripts.wow_paths import WOW_DATA_DIR
from scripts.wow_provenance.committed import committed_json
from scripts.wow_provenance.table_check import TABLE_CHECK_NAME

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
    "guild/resistFights.json": (
        FOREVER_CLIENT, "the sim's resistance fights: boss spell damage read from the client's spell tables by hand, each citing its spell",
    ),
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

#: What the Forever client tables say about a Classic fallback's facts: (missing, present). Only tables that
#: ``table_check`` asked for may be named, so a claim here can't outrun the evidence. A dataset not listed
#: has no table checked, and its row says so.
FALLBACK_TABLES: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "guild/enchantAppliers.json": (("Vendor", "NPCVendor"), ()),
    "vendors/classic/vendorSources.json": (("Vendor", "NPCVendor"), ()),
    "raidPrep/classic/sources.json": (("Vendor", "NPCVendor"), ()),
    "food/classic/recipeSources.json": (("Vendor", "NPCVendor"), ()),
    "professions/crafting/classic/sources.json": (("Vendor", "NPCVendor", "JournalEncounterItem"), ()),
    "professions/crafting/classic/trainerNpcSpells.json": (("TrainerAbility",), ()),
    "professions/crafting/classic/trainerSkills.json": (("TrainerAbility",), ("SkillLineAbility",)),
    "food/classic/trainerSkills.json": (("TrainerAbility",), ("SkillLineAbility",)),
    "worldMap/classic/classicRankTrainers.json": (("TrainerAbility",), ()),
    "dungeons/classic/bossLoot.json": (("JournalEncounter", "JournalEncounterItem", "JournalInstance"), ()),
    "gear/classic/gearSources.json": (("JournalEncounterItem",), ()),
    "items/pages/classic/NN.json": (("Vendor", "NPCVendor", "JournalEncounterItem"), ()),
    "dungeons/classic/entryRequirements.json": ((), ("LFGDungeons", "ContentTuning")),
    "worldMap/classic/classicDungeons.json": ((), ("LFGDungeons", "ContentTuning")),
    "rares/classic/rareSpawns.json": ((), ("CreatureDifficulty",)),
    "quests/classic/NN.json": ((), ("QuestLineXQuest",)),
    "dungeons/classic/dungeonQuests.json": ((), ("QuestLineXQuest",)),
    "worldMap/classic/classicQuests.json": ((), ("QuestLineXQuest",)),
}
NOT_CHECKED_TABLES = "no Forever client table was checked for this dataset"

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


def _tables_for(name: str, table_check: dict[str, Any]) -> dict[str, Any] | str:
    """The checked client tables behind a Classic fallback: missing ones, present ones, or "not checked"."""
    if name not in FALLBACK_TABLES:
        return NOT_CHECKED_TABLES
    missing, present = FALLBACK_TABLES[name]
    for tables, answers in ((missing, table_check["tablesNotFound"]), (present, table_check["tablesFound"])):
        unproven = [t for t in tables if t not in answers]
        if unproven:
            raise SystemExit(f"{name}: {unproven} were not asked for (or answered differently) in {TABLE_CHECK_NAME}")
    return {"notFound": list(missing), "found": list(present)}


def _json_files(data_dir: Path) -> Iterable[str]:
    for path in sorted(data_dir.rglob("*.json")):
        relative = path.relative_to(data_dir).as_posix()
        if relative not in (RECORD_NAME, TABLE_CHECK_NAME, "dataRefresh.json"):
            yield relative


def build_record(
    data_dir: Path = WOW_DATA_DIR, *, refresh: dict[str, Any] | None = None, table_check: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """The record from the files in ``data_dir``; ``refresh`` and ``table_check`` stand in for those two files when a run has
    them in memory and hasn't written them yet."""
    refresh = _read(data_dir / "dataRefresh.json") if refresh is None else refresh
    pinned = refresh["clientBuild"]
    grouped: dict[str, list[str]] = {}
    for path in _json_files(data_dir):
        grouped.setdefault(dataset_name(path), []).append(path)
    verified = _verification(data_dir)
    table_check = _read(data_dir / TABLE_CHECK_NAME) if table_check is None else table_check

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
            row["foreverTables"] = _tables_for(name, table_check)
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
        "foreverTableCheck": table_check,
        "datasets": datasets,
    }


def render(record: dict[str, Any]) -> str:
    return json.dumps(record, indent=2, ensure_ascii=False) + "\n"


def prepare_record(
    data_dir: Path = WOW_DATA_DIR,
    *,
    accept_removed: Iterable[str] = (),
    refresh: dict[str, Any] | None = None,
    table_check: dict[str, Any] | None = None,
) -> str:
    """The text ``datasetProvenance.json`` should hold, checked against the committed one but not written."""
    accepted = frozenset(accept_removed)
    if accepted:
        refuse_when_unattended("--accept-removed")
    record = build_record(data_dir, refresh=refresh, table_check=table_check)
    committed = committed_json(data_dir / RECORD_NAME)
    if committed is not None:
        refuse_a_worse_record(committed, record, accepted)
    return render(record)


def write_record(data_dir: Path = WOW_DATA_DIR, *, accept_removed: Iterable[str] = ()) -> None:
    text = prepare_record(data_dir, accept_removed=accept_removed)
    target = data_dir / RECORD_NAME
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, encoding="utf-8")


def refuse_a_worse_record(committed: dict[str, Any], current: dict[str, Any], accept_removed: frozenset[str] = frozenset()) -> None:
    """A run may add datasets and fill in what was unknown. It may not drop a dataset (unless it is named in
    ``accept_removed``: removed or renamed on purpose) or forget a verification the committed record has (never accepted:
    the manifest is regenerated)."""
    old = {row["name"]: row for row in committed.get("datasets", [])}
    new = {row["name"]: row for row in current["datasets"]}
    dropped = sorted(set(old) - set(new) - accept_removed)
    forgotten = sorted(name for name in set(old) & set(new) if old[name].get("verifiedAgainst") and not new[name].get("verifiedAgainst"))
    if not (dropped or forgotten):
        return
    advice = []
    if dropped:
        advice.append(
            "A dataset removed or renamed on purpose needs a person (never the daily run) to run `python -m scripts.wow_provenance "
            + " ".join(f"--accept-removed {name}" for name in dropped)
            + "`; if a data file went missing, restore it."
        )
    if forgotten:
        advice.append("A dataset that lost its verification needs `python -m scripts.wow_verify.build` to write its manifest again.")
    raise SystemExit(f"{RECORD_NAME} is not overwritten: the new record drops datasets {dropped} and forgets the verification of {forgotten}. " + " ".join(advice))


def stale_parts(committed: dict[str, Any], current: dict[str, Any]) -> list[str]:
    """What differs between two records, by top-level key and by dataset name."""
    parts = [f"{key}" for key in sorted(set(committed) | set(current)) if key != "datasets" and committed.get(key) != current.get(key)]
    old = {row["name"]: row for row in committed.get("datasets", [])}
    new = {row["name"]: row for row in current["datasets"]}
    parts += [f"dataset {name}" for name in sorted(set(old) | set(new)) if old.get(name) != new.get(name)]
    return parts


def main() -> int:
    parser = argparse.ArgumentParser(description="Write or check data/provenance/datasetProvenance.json.")
    parser.add_argument("--check", action="store_true", help="exit 1, naming what differs, when the committed record is stale")
    parser.add_argument(
        "--accept-removed", action="append", default=[], metavar="DATASET",
        help="write the record even though this dataset (a name from the record, e.g. items/items.json) was removed or renamed on purpose; repeatable",
    )
    args = parser.parse_args()
    if not args.check:
        write_record(accept_removed=args.accept_removed)
        return 0
    target = WOW_DATA_DIR / RECORD_NAME
    current = build_record()
    if target.exists() and target.read_text(encoding="utf-8") == render(current):
        return 0
    committed = json.loads(target.read_text(encoding="utf-8")) if target.exists() else {}
    print("stale: " + ", ".join(stale_parts(committed, current)) + ". Run `python -m scripts.wow_provenance`.")
    return 1
