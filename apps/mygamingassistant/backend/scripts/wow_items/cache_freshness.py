"""Refuse to build from a hotfix cache that would drop items the committed item list already holds.

Two checks, because two machines' caches cannot be ranked by size: each holds on-demand records the
other lacks, so a cache with more records can still lack committed items.

* Age: the client build and the newest real hotfix push are the server's own numbers, the same on
  every machine, so a lower build, or (on the same build) a lower newest push, is an old copy (a
  backup, a reinstalled client). A header that records no push (every header written before the push
  was recorded) can only be dated by its record count, so on the same build that count still has to
  be matched: fail closed.
* Coverage: every item id in the committed ``items.json`` must still be in the merged item tables,
  unless the cache marks it removed. This is what actually protects the committed items.

The committed ``items.json`` header records what it was built from, in its ``source`` text:
``... hotfix cache (build 71427, 15,867 records, newest hotfix 4521)``. The record count is kept
there for the reader; it is compared only when the header records no push.
"""
from __future__ import annotations

import json
import re
from collections.abc import Collection, Iterable
from dataclasses import dataclass
from pathlib import Path

_STATE = re.compile(r"\(build (?P<build>\d+), (?P<records>[\d,]+) records(?:, newest hotfix (?P<push>\d+))?\)")
_HEADER_BYTES = 4096
_SHOWN_IDS = 10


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
    if local.build == committed.build:
        if committed.newest_push is not None:
            if (local.newest_push or 0) < committed.newest_push:
                reasons.append(f"newest hotfix {local.newest_push or 0} is older than the committed {committed.newest_push}")
        elif local.records < committed.records:
            # A header with no recorded push has nothing but the record count to date it by: fail closed.
            reasons.append(f"{local.records:,} records, fewer than the committed {committed.records:,} (it records no newest hotfix)")
    return reasons


def committed_item_ids(items_path: Path) -> frozenset[int]:
    """Every item id in the committed list; empty when there is no list yet."""
    if not items_path.is_file():
        return frozenset()
    return frozenset(int(row[0]) for row in json.loads(items_path.read_text(encoding="utf-8"))["items"])


def refuse_dropped_items(
    committed_ids: Iterable[int], present_ids: Collection[int], removed_ids: Collection[int], table: str = "ItemSparse"
) -> None:
    """Stop the run when a committed item is neither in the new *table* nor marked removed by the cache."""
    dropped = sorted(item_id for item_id in committed_ids if item_id not in present_ids and item_id not in removed_ids)
    if dropped:
        shown = ", ".join(str(item_id) for item_id in dropped[:_SHOWN_IDS])
        more = "" if len(dropped) <= _SHOWN_IDS else f" and {len(dropped) - _SHOWN_IDS:,} more"
        raise SystemExit(
            f"The WoW Forever hotfix cache leaves {len(dropped):,} item(s) the committed item list holds out of {table} "
            f"(ids {shown}{more}), and it does not mark them removed.\n"
            "Another machine's cache holds items this one has not seen, so a cache with more records can still lack some. "
            "Building from it would silently drop them.\n"
            "To recover: log in on the current build and play until the client has requested those items (bags, vendors, "
            "the auction house, loot), or point --hotfix-cache / WOW_FOREVER_HOTFIX_CACHE at the cache that has them.\n"
            "This stop can come from a late generator (food), after `apply` repinned sources.py and rewrote earlier "
            "generators' output: re-run `apply` once the cache is fixed, or discard the worktree."
        )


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
            "The client may reset DBCache.bin when it moves to a new build, so a refresh right after a patch can be "
            "refused until the client is on the current build.\n"
            "To recover: log in on the current build and play (open bags, vendors, the auction house, loot) so the client "
            "re-requests the items it sees, then run again; or point --hotfix-cache / WOW_FOREVER_HOTFIX_CACHE at a "
            "newer saved copy of DBCache.bin."
        )
