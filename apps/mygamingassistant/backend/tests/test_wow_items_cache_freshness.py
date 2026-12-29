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
    refuse_dropped_items,
    refuse_stale_cache,
    stale_reasons,
)
from scripts.wow_items.forever_items import COMMITTED_ITEMS
from scripts.wow_items.hotfix_cache import (
    ENTRY,
    HEADER,
    MAGIC,
    ON_DEMAND_PUSH_BASE,
    STATUS_RECORD_REMOVED,
    STATUS_VALID,
    SUPPORTED_VERSION,
    HotfixCache,
    HotfixEntry,
    newest_push_id,
)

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
        (CacheState(71427, 15_867, 4520), "newest hotfix 4520 is older than the committed 4521"),
        (CacheState(71400, 15_867, 4521), "build 71400 is older than the committed 71427"),
    ],
)
def test_an_older_cache_is_named_by_what_is_older(local: CacheState, mentions: str) -> None:
    assert any(mentions in reason for reason in stale_reasons(COMMITTED, local))


@pytest.mark.parametrize(
    "local",
    [
        COMMITTED,
        CacheState(71500, 16_000, 4600),
        CacheState(71427, 100, 4521),  # fewer records is no evidence of age: two machines' caches hold different ones
        CacheState(71500, 100, 1),  # a newer build may number its pushes afresh
    ],
)
def test_a_cache_as_new_as_the_committed_one_passes(local: CacheState) -> None:
    assert stale_reasons(COMMITTED, local) == []


def test_a_header_with_no_recorded_push_compares_only_build_and_records() -> None:
    assert stale_reasons(CacheState(71427, 15_867, None), CacheState(71427, 15_867, None)) == []


def test_a_cache_without_a_recorded_push_is_stale_against_a_header_that_has_one() -> None:
    assert stale_reasons(COMMITTED, CacheState(71427, 15_867, None))


def test_refusing_names_every_stale_reason(tmp_path: Path) -> None:
    path = _items_file(tmp_path, f"cache {describe(COMMITTED)}")
    with pytest.raises(SystemExit) as stopped:
        refuse_stale_cache(path, CacheState(71400, 100, 1))
    message = str(stopped.value)
    assert "build 71400 is older" in message and "may be refused" not in message and "log in on the current build" in message


def test_no_committed_list_means_nothing_to_compare(tmp_path: Path) -> None:
    refuse_stale_cache(tmp_path / "missing.json", CacheState(1, 1, 1))


def test_a_committed_list_that_names_no_cache_means_nothing_to_compare(tmp_path: Path) -> None:
    refuse_stale_cache(_items_file(tmp_path, "built by hand"), CacheState(1, 1, 1))


def _cache(records: int, *, push_id: int = 4521, build: int = 71427) -> HotfixCache:
    """A cache holding *records* Item records, with nothing in them (none is decoded before the check)."""
    entries = tuple(
        HotfixEntry(0, push_id, 0, forever_items.TABLE_HASHES["Item"], record_id, STATUS_VALID, b"")
        for record_id in range(records)
    )
    return HotfixCache(9, build, entries)


def test_a_cache_state_counts_each_item_record_once_and_ignores_on_demand_pushes() -> None:
    cache = _cache(3, push_id=7)
    on_demand = HotfixEntry(0, ON_DEMAND_PUSH_BASE + 1, 0, forever_items.TABLE_HASHES["ItemSparse"], 1, STATUS_VALID, b"")
    assert forever_items.cache_state(HotfixCache(9, 71427, (*cache.entries, on_demand))) == CacheState(71427, 4, 7)


def _use_cache(monkeypatch: pytest.MonkeyPatch, tmp_path: Path, cache: HotfixCache) -> None:
    monkeypatch.setattr(forever_items, "COMMITTED_ITEMS", _items_file(tmp_path, f"cache {describe(CacheState(71427, 5, 4521))}"))
    monkeypatch.setattr(forever_items, "read_hotfix_cache", lambda _path: cache)


def test_every_table_loader_refuses_a_stale_cache_before_it_decodes_anything(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _use_cache(monkeypatch, tmp_path, _cache(2, push_id=4520))
    monkeypatch.setattr(forever_items, "wago_table", lambda *_a, **_k: pytest.fail("loaded tables from a stale cache"))

    with pytest.raises(SystemExit, match="older than the one the committed item list"):
        forever_items.load_forever_tables(tmp_path / "DBCache.bin", ("Item", "ItemSparse", "SpellName"))


def test_the_refresh_preflight_names_the_reset_and_how_to_recover(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    _use_cache(monkeypatch, tmp_path, _cache(2, push_id=4520))

    with pytest.raises(SystemExit) as stopped:
        forever_items.refuse_stale_hotfix_cache(tmp_path / "DBCache.bin")

    message = str(stopped.value)
    assert "may reset DBCache.bin" in message and "log in on the current build" in message and "--hotfix-cache" in message


def test_a_cache_as_new_as_the_committed_list_passes_the_preflight(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    _use_cache(monkeypatch, tmp_path, _cache(1))
    forever_items.refuse_stale_hotfix_cache(tmp_path / "DBCache.bin")


# Two machines' caches, as real cache files: each holds on-demand records the other lacks.
_SPARSE = forever_items.TABLE_HASHES["ItemSparse"]


def _cache_file(path: Path, records: dict[int, int]) -> Path:
    """A real DBCache.bin holding ItemSparse records; the value is the entry's status (valid or removed)."""
    blob = HEADER.pack(MAGIC, SUPPORTED_VERSION, 71427, bytes(32))
    for record_id, status in records.items():
        blob += ENTRY.pack(MAGIC, 0, ON_DEMAND_PUSH_BASE + record_id, 0, _SPARSE, record_id, 0, status)
    path.write_bytes(blob)
    return path


def _committed_list(tmp_path: Path, ids: list[int]) -> Path:
    rows = ",\n".join(f"[{item_id},\"item {item_id}\"]" for item_id in ids)
    path = tmp_path / "items.json"
    path.write_text(
        f'{{"source":"cache {describe(CacheState(71427, len(ids), 0))}","clientBuild":"1.60.1.71427","columns":[],"items":[\n{rows}\n]}}\n',
        encoding="utf-8",
    )
    return path


def _load_with(
    monkeypatch: pytest.MonkeyPatch,
    committed: Path,
    cache_file: Path,
    base_ids: list[int],
    *,
    tables: tuple[str, ...] = ("ItemSparse",),
    item_base_ids: list[int] | None = None,
) -> None:
    monkeypatch.setattr(forever_items, "COMMITTED_ITEMS", committed)
    monkeypatch.setattr(forever_items, "CACHE_DIR", cache_file.parent / "copy")
    monkeypatch.setattr(
        forever_items,
        "wago_table",
        lambda table, **_k: [{"ID": item_id} for item_id in (item_base_ids if table == "Item" and item_base_ids is not None else base_ids)],
    )
    monkeypatch.setattr(forever_items, "wowdbdefs_definition", lambda *_a, **_k: "")
    monkeypatch.setattr(
        forever_items,
        "cache_overlay",
        lambda cache, table, _definition: {
            record_id: None if data is None else {"ID": record_id}
            for record_id, data in forever_items.latest_records(cache.entries, forever_items.TABLE_HASHES[table]).items()
        },
    )
    forever_items.load_forever_tables(cache_file, tables)


def test_a_cache_with_more_records_but_other_items_is_refused(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    committed = _committed_list(tmp_path, [1, 2, 3, 100, 101])
    other_machine = _cache_file(tmp_path / "pc.bin", {200: STATUS_VALID, 201: STATUS_VALID, 202: STATUS_VALID, 203: STATUS_VALID})

    with pytest.raises(SystemExit) as stopped:
        _load_with(monkeypatch, committed, other_machine, base_ids=[1, 2, 3])

    assert "leaves 2 item(s)" in str(stopped.value) and "ids 100, 101" in str(stopped.value)


def test_a_cache_that_holds_every_committed_item_passes_even_with_fewer_records(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    committed = _committed_list(tmp_path, [1, 2, 3, 100, 101])
    this_machine = _cache_file(tmp_path / "mac.bin", {100: STATUS_VALID, 101: STATUS_VALID})
    _load_with(monkeypatch, committed, this_machine, base_ids=[1, 2, 3])


def test_an_item_the_cache_marks_removed_may_leave_the_list(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    committed = _committed_list(tmp_path, [1, 100])
    removed = _cache_file(tmp_path / "removed.bin", {100: STATUS_RECORD_REMOVED})
    _load_with(monkeypatch, committed, removed, base_ids=[1, 100])


def test_a_removal_the_cache_does_not_record_is_not_assumed(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    committed = _committed_list(tmp_path, [1, 100])
    with pytest.raises(SystemExit, match=r"leaves 1 item\(s\)"):
        _load_with(monkeypatch, committed, _cache_file(tmp_path / "empty.bin", {}), base_ids=[1])


def test_the_refusal_lists_a_few_ids_and_counts_the_rest() -> None:
    with pytest.raises(SystemExit) as stopped:
        refuse_dropped_items(range(1, 31), set(), set())
    assert "leaves 30 item(s)" in str(stopped.value) and "and 20 more" in str(stopped.value)


def test_an_item_with_no_item_row_is_refused_too(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """The item build needs an Item and an ItemSparse row for every item."""
    committed = _committed_list(tmp_path, [1, 100])
    cache = _cache_file(tmp_path / "sparse-only.bin", {100: STATUS_VALID})
    with pytest.raises(SystemExit) as stopped:
        _load_with(monkeypatch, committed, cache, base_ids=[1], tables=("Item", "ItemSparse"), item_base_ids=[1])
    assert "out of Item (ids 100)" in str(stopped.value)


def test_the_coverage_stop_says_what_it_leaves_behind() -> None:
    with pytest.raises(SystemExit, match="re-run `apply`"):
        refuse_dropped_items([1], set(), set())


# The committed header's real shape: the build and record count, and no newest hotfix push.
_REAL_HEADER = CacheState(build=71427, records=15_867, newest_push=None)


def test_this_macs_cache_is_refused_against_the_real_committed_header(tmp_path: Path) -> None:
    """Build 71427, 15,418 records, newest push 115062: the same build, no push to compare, fewer records."""
    path = _items_file(tmp_path, f"cache {describe(_REAL_HEADER)}")
    with pytest.raises(SystemExit) as stopped:
        refuse_stale_cache(path, CacheState(71427, 15_418, 115_062))
    assert "15,418 records, fewer than the committed 15,867" in str(stopped.value)


def test_a_header_with_no_push_still_refuses_fewer_records_on_the_same_build_only() -> None:
    assert stale_reasons(_REAL_HEADER, CacheState(71427, 15_866, 115_062))
    assert stale_reasons(_REAL_HEADER, CacheState(71427, 15_867, None)) == []
    assert stale_reasons(_REAL_HEADER, CacheState(71500, 100, 1)) == []  # a newer build is newer whatever it holds
