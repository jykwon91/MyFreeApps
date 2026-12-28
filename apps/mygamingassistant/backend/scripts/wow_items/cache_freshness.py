"""Refuse to build from a hotfix cache older than the one the committed item list came from.

The client cache only ever grows while the game is played, so a copy with fewer records, or a
newest hotfix push below the committed one, is an old copy (a backup, a reinstalled client). A
build from it would silently drop every item the newer cache carried.

The committed ``items.json`` header records what it was built from, in its ``source`` text:
``... hotfix cache (build 71427, 15,867 records, newest hotfix 4521)``.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

_STATE = re.compile(r"\(build (?P<build>\d+), (?P<records>[\d,]+) records(?:, newest hotfix (?P<push>\d+))?\)")
_HEADER_BYTES = 4096


@dataclass(frozen=True)
class CacheState:
    build: int
    records: int
    newest_push: int | None


def describe(state: CacheState) -> str:
    """The text ``parse_source`` reads back; ``ForeverTables.source`` embeds it."""
    newest = "" if state.newest_push is None else f", newest hotfix {state.newest_push}"
    return f"(build {state.build}, {state.records:,} records{newest})"


def parse_source(source: str) -> CacheState | None:
    found = _STATE.search(source)
    if found is None:
        return None
    push = found["push"]
    return CacheState(int(found["build"]), int(found["records"].replace(",", "")), None if push is None else int(push))


def committed_state(items_path: Path) -> CacheState | None:
    """What the committed item list was built from; None when there is no list yet or it says nothing."""
    if not items_path.is_file():
        return None
    with items_path.open(encoding="utf-8") as handle:
        head = handle.read(_HEADER_BYTES)
    source = head.split(',"clientBuild"', 1)[0]
    try:
        return parse_source(json.loads(source + "}")["source"])
    except (json.JSONDecodeError, KeyError):
        return None


def stale_reasons(committed: CacheState, local: CacheState) -> list[str]:
    reasons = []
    if local.build < committed.build:
        reasons.append(f"build {local.build} is older than the committed {committed.build}")
    if local.records < committed.records:
        reasons.append(f"{local.records:,} records, fewer than the committed {committed.records:,}")
    if committed.newest_push is not None and (local.newest_push or 0) < committed.newest_push:
        reasons.append(f"newest hotfix {local.newest_push or 0} is older than the committed {committed.newest_push}")
    return reasons


def refuse_stale_cache(items_path: Path, local: CacheState) -> None:
    """Stop the run when the local cache is older than what ``items_path`` was built from."""
    committed = committed_state(items_path)
    if committed is None:
        return
    reasons = stale_reasons(committed, local)
    if reasons:
        raise SystemExit(
            "The WoW Forever hotfix cache is older than the one the committed item list was built from: "
            + "; ".join(reasons)
            + ".\nBuilding from it would silently undo hotfixes already committed.\n"
            "The client may reset DBCache.bin when it moves to a new build, so a refresh right after a patch is refused "
            "until the cache has grown back past the committed record count.\n"
            "To recover: log in on the current build and play (open bags, vendors, the auction house, loot) so the client "
            "re-requests the items it sees, then run again; or point --hotfix-cache / WOW_FOREVER_HOTFIX_CACHE at a "
            "newer saved copy of DBCache.bin."
        )
