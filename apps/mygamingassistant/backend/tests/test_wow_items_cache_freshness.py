"""A stale hotfix cache must stop the item build, not silently undo committed hotfixes."""
from __future__ import annotations

from pathlib import Path

import pytest

from scripts.wow_items import forever_items
from scripts.wow_items.cache_freshness import (
    CacheState,
    committed_state,
    describe,
    parse_source,
    refuse_stale_cache,
    stale_reasons,
)
from scripts.wow_items.forever_items import COMMITTED_ITEMS, ForeverTables
from scripts.wow_items.hotfix_cache import ON_DEMAND_PUSH_BASE, STATUS_VALID, HotfixEntry, newest_push_id

COMMITTED = CacheState(build=71427, records=15_867, newest_push=4521)


def _items_file(tmp_path: Path, source: str) -> Path:
    path = tmp_path / "items.json"
    path.write_text(f'{{"source":"{source}","clientBuild":"1.60.1.71427","columns":[],"items":[\n]}}\n', encoding="utf-8")
    return path


def _entry(push_id: int) -> HotfixEntry:
    return HotfixEntry(0, push_id, 0, 0, 1, STATUS_VALID, b"")


def test_a_state_reads_back_from_the_text_it_was_written_as() -> None:
    assert parse_source(f"wago.tools plus the cache {describe(COMMITTED)}") == COMMITTED


def test_a_header_from_before_the_newest_hotfix_was_recorded_still_reads() -> None:
    assert parse_source("cache (build 71427, 15,867 records)") == CacheState(71427, 15_867, None)


def test_the_committed_item_list_names_the_cache_it_was_built_from() -> None:
    state = committed_state(COMMITTED_ITEMS)
    assert state is not None and state.records > 0 and state.build > 0


def test_newest_push_ignores_on_demand_replies() -> None:
    entries = [_entry(12), _entry(ON_DEMAND_PUSH_BASE + 647), _entry(40)]
    assert newest_push_id(entries) == 40
    assert newest_push_id([_entry(ON_DEMAND_PUSH_BASE + 1)]) == 0


@pytest.mark.parametrize(
    ("local", "mentions"),
    [
        (CacheState(71427, 15_866, 4521), "fewer than the committed 15,867"),
        (CacheState(71427, 15_867, 4520), "newest hotfix 4520 is older than the committed 4521"),
        (CacheState(71400, 15_867, 4521), "build 71400 is older than the committed 71427"),
    ],
)
def test_an_older_cache_is_named_by_what_is_older(local: CacheState, mentions: str) -> None:
    assert any(mentions in reason for reason in stale_reasons(COMMITTED, local))


@pytest.mark.parametrize("local", [COMMITTED, CacheState(71500, 16_000, 4600)])
def test_a_cache_as_new_as_the_committed_one_passes(local: CacheState) -> None:
    assert stale_reasons(COMMITTED, local) == []


def test_a_header_with_no_recorded_push_compares_only_build_and_records() -> None:
    assert stale_reasons(CacheState(71427, 15_867, None), CacheState(71427, 15_867, None)) == []


def test_a_cache_without_a_recorded_push_is_stale_against_a_header_that_has_one() -> None:
    assert stale_reasons(COMMITTED, CacheState(71427, 15_867, None))


def test_refusing_names_every_stale_reason(tmp_path: Path) -> None:
    path = _items_file(tmp_path, f"cache {describe(COMMITTED)}")
    with pytest.raises(SystemExit) as stopped:
        refuse_stale_cache(path, CacheState(71427, 100, 1))
    message = str(stopped.value)
    assert "fewer than the committed 15,867" in message and "newest hotfix 1 is older" in message


def test_no_committed_list_means_nothing_to_compare(tmp_path: Path) -> None:
    refuse_stale_cache(tmp_path / "missing.json", CacheState(1, 1, 1))


def test_a_committed_list_that_names_no_cache_means_nothing_to_compare(tmp_path: Path) -> None:
    refuse_stale_cache(_items_file(tmp_path, "built by hand"), CacheState(1, 1, 1))


def test_the_item_loader_refuses_a_stale_cache_before_it_returns_rows(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(forever_items, "COMMITTED_ITEMS", _items_file(tmp_path, f"cache {describe(COMMITTED)}"))
    stale = ForeverTables({"Item": {}, "ItemSparse": {}}, cache_build=71427, from_cache=10, newest_push=4521)
    monkeypatch.setattr(forever_items, "load_forever_tables", lambda *args, **kwargs: stale)

    with pytest.raises(SystemExit, match="older than the one the committed item list"):
        forever_items.load_forever_item_tables(tmp_path / "DBCache.bin")


def test_the_item_loader_accepts_a_cache_as_new_as_the_committed_list(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(forever_items, "COMMITTED_ITEMS", _items_file(tmp_path, f"cache {describe(COMMITTED)}"))
    fresh = ForeverTables({"Item": {}, "ItemSparse": {}}, cache_build=71427, from_cache=15_867, newest_push=4521)
    monkeypatch.setattr(forever_items, "load_forever_tables", lambda *args, **kwargs: fresh)
    monkeypatch.setattr(forever_items, "wago_table", lambda name: [])

    assert forever_items.load_forever_item_tables(tmp_path / "DBCache.bin").source.endswith(describe(COMMITTED))
