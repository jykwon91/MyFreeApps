"""Each repo's advisory lock takes the same ``(namespace, key)`` it always has.

Old and new code run side by side during a rolling deploy, so a lock whose key changes
lets them race. These call the real repo functions with a recording session and pin the
literal numbers and SQL, so an edit to a caller (namespace bytes, the id's byte form, the
region's case) fails here instead of in production.
"""
from __future__ import annotations

import uuid
from typing import Any, cast

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.wow import character_repo, price_feed_repo, server_status_sample_repo, sim_baseline_repo

_GAME_ID = uuid.UUID("12345678-1234-5678-1234-567812345678")
_GUILD_ID = uuid.UUID("12345678-1234-5678-1234-567812345678")

_NS_CHARACTER = 1711436938
_NS_SIM = 1029897050
_NS_PRICE_FEED = 1925075038
_NS_SERVER_STATUS = 965658085

_TRY_LOCK_SQL = "SELECT pg_try_advisory_xact_lock(:ns, :key)"
_PROBE_SQL = (
    "SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND granted "
    "AND classid = CAST(:ns AS oid) AND objid = CAST(:key AS oid) AND objsubid = 2)"
)


class _Result:
    def __init__(self, value: bool) -> None:
        self._value = value

    def scalar_one(self) -> bool:
        return self._value


class _RecordingSession:
    def __init__(self, answer: bool = True) -> None:
        self.calls: list[tuple[str, dict[str, Any]]] = []
        self._answer = answer

    async def execute(self, statement: Any, params: dict[str, Any]) -> _Result:
        self.calls.append((str(statement), params))
        return _Result(self._answer)

    def as_session(self) -> AsyncSession:
        return cast(AsyncSession, self)


@pytest.mark.asyncio
async def test_character_lock_keys_on_the_decimal_text_of_the_blizzard_id() -> None:
    db = _RecordingSession()
    await character_repo.lock_character(db.as_session(), 987654321)
    assert db.calls == [("SELECT pg_advisory_xact_lock(:ns, :key)", {"ns": _NS_CHARACTER, "key": 23003649})]


@pytest.mark.asyncio
async def test_sim_guild_lock_hashes_the_hyphenated_guild_uuid_text() -> None:
    db = _RecordingSession()
    await sim_baseline_repo.lock_guild(db.as_session(), _GUILD_ID)
    assert db.calls == [(
        "SELECT pg_advisory_xact_lock(:namespace, hashtext(:scope))",
        {"namespace": _NS_SIM, "scope": "12345678-1234-5678-1234-567812345678"},
    )]


@pytest.mark.asyncio
async def test_price_refresh_try_lock_keys_on_the_game_uuid_bytes() -> None:
    db = _RecordingSession(answer=True)
    assert await price_feed_repo.try_refresh_lock(db.as_session(), _GAME_ID) is True
    assert db.calls == [(_TRY_LOCK_SQL, {"ns": _NS_PRICE_FEED, "key": 1773289872})]


@pytest.mark.asyncio
async def test_price_refresh_probe_reads_the_same_key_the_lock_takes() -> None:
    db = _RecordingSession(answer=False)
    assert await price_feed_repo.refresh_in_progress(db.as_session(), _GAME_ID) is False
    assert db.calls == [(_PROBE_SQL, {"ns": _NS_PRICE_FEED, "key": 1773289872})]


@pytest.mark.asyncio
@pytest.mark.parametrize(("region", "key"), [("us", 1520287690), ("US", 1954003872)])
async def test_server_status_try_lock_keys_on_the_region_as_given(region: str, key: int) -> None:
    taken = _RecordingSession(answer=True)
    assert await server_status_sample_repo.try_lock_region(taken.as_session(), region) is True
    assert taken.calls == [(_TRY_LOCK_SQL, {"ns": _NS_SERVER_STATUS, "key": key})]

    held = _RecordingSession(answer=False)
    assert await server_status_sample_repo.try_lock_region(held.as_session(), region) is False
