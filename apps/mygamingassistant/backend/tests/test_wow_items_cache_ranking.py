"""Which entry wins in a hotfix cache, and whether the merged view and the freshness guard agree on it.

The fixture ``fixtures/wow/mac-dbcache-slice.bin`` is a cut of this Mac's real ``DBCache.bin`` (build 71427): ten
ItemSparse records with every entry the client holds for each, plus the cache's newest real push. The committed
item list was built from the other machine's cache, so its header (build 71427, no recorded push) stands in for it.
"""
from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import pytest

from scripts.wow_items.cache_freshness import CacheState, stale_reasons
from scripts.wow_items.forever_items import TABLE_HASHES, cache_state
from scripts.wow_items.hotfix_cache import (
    HotfixCache,
    HotfixEntry,
    is_real_push,
    latest_records,
    newest_push_id,
    parse_hotfix_cache,
)

SPARSE = TABLE_HASHES["ItemSparse"]
SLICE = Path(__file__).parent / "fixtures" / "wow" / "mac-dbcache-slice.bin"
BOTH = 2140  # holds a real push (112720) and an on-demand reply with the same bytes
ON_DEMAND_ONLY = 647
REAL_ONLY = 269716
REMOVED = 289438
NEWEST_REAL_PUSH = 115062


@pytest.fixture(scope="module")
def mac() -> HotfixCache:
    return parse_hotfix_cache(SLICE.read_bytes())


def _entries_of(cache: HotfixCache, record_id: int) -> list[HotfixEntry]:
    return [entry for entry in cache.entries if entry.table_hash == SPARSE and entry.record_id == record_id]


def _push(cache: HotfixCache, record_id: int) -> HotfixEntry:
    return next(entry for entry in _entries_of(cache, record_id) if is_real_push(entry))


def _reply(cache: HotfixCache, record_id: int) -> HotfixEntry:
    return next(entry for entry in _entries_of(cache, record_id) if not is_real_push(entry))


def test_the_slice_is_a_real_cache(mac: HotfixCache) -> None:
    assert mac.build == 71427
    assert newest_push_id(mac.entries) == NEWEST_REAL_PUSH
    assert _push(mac, BOTH).push_id < _reply(mac, BOTH).push_id
    assert all(not is_real_push(entry) for entry in _entries_of(mac, ON_DEMAND_ONLY))


def test_the_real_cache_reads_the_same_whichever_way_it_is_ranked(mac: HotfixCache) -> None:
    """On this machine's real data a reply and a push agree, so ranking by push changes nothing here."""
    records = latest_records(mac.entries, SPARSE)
    assert records[BOTH] == _push(mac, BOTH).data == _reply(mac, BOTH).data
    assert records[ON_DEMAND_ONLY] is not None and records[REAL_ONLY] is not None and records[REMOVED] is None


def test_a_newer_real_push_outranks_an_on_demand_reply(mac: HotfixCache) -> None:
    """The reply's id (0x1000000 + record) is above every push, but the hotfix is the newer answer."""
    hotfix = replace(_push(mac, REAL_ONLY), record_id=BOTH, push_id=NEWEST_REAL_PUSH)
    other_reply = replace(_reply(mac, BOTH), data=_entries_of(mac, ON_DEMAND_ONLY)[0].data)

    for order in ((hotfix, other_reply), (other_reply, hotfix)):
        assert latest_records(order, SPARSE)[BOTH] == hotfix.data


def test_a_real_removal_outranks_an_on_demand_reply(mac: HotfixCache) -> None:
    removal = replace(_entries_of(mac, REMOVED)[0], record_id=BOTH)
    assert latest_records([removal, _reply(mac, BOTH)], SPARSE)[BOTH] is None


def test_without_a_real_push_the_later_on_demand_reply_wins(mac: HotfixCache) -> None:
    first = _entries_of(mac, ON_DEMAND_ONLY)[0]
    later = replace(first, data=_entries_of(mac, REAL_ONLY)[0].data)
    assert latest_records([first, later], SPARSE)[ON_DEMAND_ONLY] == later.data


def test_a_cache_with_older_pushes_is_old_by_the_guard_and_its_replies_do_not_make_it_newer(mac: HotfixCache) -> None:
    """Two caches of one build; the older one's real pushes are older but it also holds an on-demand reply.

    The merged view keeps the real push over the reply, and the guard dates the cache by the real pushes alone:
    both use the one ranking, so the reply neither wins a record nor hides the cache's age.
    """
    older_push = replace(_push(mac, BOTH), push_id=100)
    older = HotfixCache(9, mac.build, (older_push, replace(_reply(mac, BOTH), data=b"a reply from another moment")))

    assert latest_records(older.entries, SPARSE)[BOTH] == older_push.data
    committed = cache_state(mac)
    assert committed.newest_push == NEWEST_REAL_PUSH
    assert stale_reasons(committed, cache_state(older)) == [f"newest hotfix 100 is older than the committed {NEWEST_REAL_PUSH}"]


def test_the_real_cache_is_current_against_its_own_state(mac: HotfixCache) -> None:
    assert stale_reasons(cache_state(mac), cache_state(mac)) == []


def test_the_real_cache_is_refused_against_the_other_machines_header_by_record_count(mac: HotfixCache) -> None:
    """The committed header records no push, so the same build is dated by records: fail closed."""
    assert stale_reasons(CacheState(71427, 15_867, None), CacheState(71427, 15_418, newest_push_id(mac.entries)))


def test_the_higher_of_two_real_pushes_wins_in_either_file_order(mac: HotfixCache) -> None:
    new = replace(_push(mac, REAL_ONLY), record_id=BOTH, push_id=200)
    old = replace(_push(mac, BOTH), push_id=100)
    for order in ((new, old), (old, new)):
        assert latest_records(order, SPARSE)[BOTH] == new.data != old.data


def test_an_entry_with_no_push_number_ranks_like_a_reply(mac: HotfixCache) -> None:
    """Push id -1 (unique id 0xFFFFFFFF) is no real push: a reply beats it, a real push beats it."""
    unnumbered = replace(_push(mac, BOTH), push_id=-1, unique_id=0xFFFFFFFF, data=b"unnumbered")
    reply = _reply(mac, BOTH)
    push = _push(mac, BOTH)
    for order in ((unnumbered, reply), (reply, unnumbered)):
        assert latest_records(order, SPARSE)[BOTH] == reply.data
    for order in ((unnumbered, push), (push, unnumbered)):
        assert latest_records(order, SPARSE)[BOTH] == push.data
    assert newest_push_id([unnumbered]) == 0
    assert newest_push_id([*mac.entries, unnumbered]) == NEWEST_REAL_PUSH
