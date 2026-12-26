"""The shared lock helpers issue exactly the SQL and arguments each app's own code did before.

A lock key that changed would let old and new code race during a rolling deploy, so each
caller is pinned: the pre-extraction statement text and key derivation are reproduced here
from the old code, and the namespaces are pinned as literals.
"""
from __future__ import annotations

import uuid
import zlib
from typing import Any

import pytest
from platform_shared.db.advisory_lock import (
    is_scope_locked,
    lock_int,
    lock_scope,
    lock_scope_hashed,
    try_lock_scope,
)


class _Result:
    def scalar_one(self) -> bool:
        return True


class _RecordingSession:
    def __init__(self) -> None:
        self.calls: list[tuple[str, dict[str, Any]]] = []

    async def execute(self, statement: Any, params: dict[str, Any]) -> _Result:
        self.calls.append((str(statement), params))
        return _Result()


def _old_key(data: bytes) -> int:
    return zlib.crc32(data) & 0x7FFFFFFF


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        (b"mga.wow_character", 1711436938),
        (b"mga.wow_sim", 1029897050),
        (b"mga.wow_price_feed", 1925075038),
        (b"mga.wow_server_status_sample", 965658085),
    ],
)
def test_namespaces_are_pinned(name: bytes, expected: int) -> None:
    assert lock_int(name) == expected == _old_key(name)


@pytest.mark.asyncio
async def test_character_lock_matches_old_code() -> None:
    db = _RecordingSession()
    character_id = 123456789
    await lock_scope(db, lock_int(b"mga.wow_character"), lock_int(str(character_id).encode()))  # type: ignore[arg-type]
    assert db.calls == [(
        "SELECT pg_advisory_xact_lock(:ns, :key)",
        {"ns": _old_key(b"mga.wow_character"), "key": zlib.crc32(str(character_id).encode()) & 0x7FFFFFFF},
    )]


@pytest.mark.asyncio
async def test_sim_guild_lock_matches_old_code() -> None:
    db = _RecordingSession()
    guild_id = uuid.UUID("12345678-1234-5678-1234-567812345678")
    await lock_scope_hashed(db, lock_int(b"mga.wow_sim"), str(guild_id))  # type: ignore[arg-type]
    assert db.calls == [(
        "SELECT pg_advisory_xact_lock(:namespace, hashtext(:scope))",
        {"namespace": _old_key(b"mga.wow_sim"), "scope": str(guild_id)},
    )]


@pytest.mark.asyncio
async def test_price_feed_try_lock_and_probe_match_old_code() -> None:
    db = _RecordingSession()
    game_id = uuid.UUID("12345678-1234-5678-1234-567812345678")
    ns, key = lock_int(b"mga.wow_price_feed"), lock_int(game_id.bytes)
    assert await try_lock_scope(db, ns, key)  # type: ignore[arg-type]
    assert await is_scope_locked(db, ns, key)  # type: ignore[arg-type]
    old = {"ns": _old_key(b"mga.wow_price_feed"), "key": zlib.crc32(game_id.bytes) & 0x7FFFFFFF}
    assert db.calls[0] == ("SELECT pg_try_advisory_xact_lock(:ns, :key)", old)
    probe_sql, probe_params = db.calls[1]
    assert probe_sql == (
        "SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND granted "
        "AND classid = CAST(:ns AS oid) AND objid = CAST(:key AS oid) AND objsubid = 2)"
    )
    assert probe_params == old


@pytest.mark.asyncio
async def test_server_status_try_lock_matches_old_code() -> None:
    db = _RecordingSession()
    await try_lock_scope(db, lock_int(b"mga.wow_server_status_sample"), lock_int(b"us"))  # type: ignore[arg-type]
    assert db.calls == [(
        "SELECT pg_try_advisory_xact_lock(:ns, :key)",
        {"ns": _old_key(b"mga.wow_server_status_sample"), "key": zlib.crc32(b"us") & 0x7FFFFFFF},
    )]
