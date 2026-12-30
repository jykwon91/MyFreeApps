"""What the shared advisory-lock helpers do, independent of any app.

Each app pins its own namespaces and keys against its real repo functions; this pins
only the helpers' semantics: the key derivation and the SQL each one issues.
"""
from __future__ import annotations

from typing import Any, cast

import pytest
from platform_shared.db.advisory_lock import (
    is_scope_locked,
    lock_int,
    lock_scope,
    lock_scope_bigint,
    lock_scope_hashed,
    try_lock_scope,
)
from sqlalchemy.ext.asyncio import AsyncSession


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


def test_lock_int_is_crc32_masked_to_31_bits() -> None:
    assert lock_int(b"b") == 1908338681  # crc32 already below 2**31: unchanged
    assert lock_int(b"a") == 1756872259  # crc32 is 3904355907: the top bit is cleared


@pytest.mark.asyncio
async def test_lock_scope_takes_the_blocking_two_int_lock() -> None:
    db = _RecordingSession()
    await lock_scope(db.as_session(), 1, 2)
    assert db.calls == [("SELECT pg_advisory_xact_lock(:ns, :key)", {"ns": 1, "key": 2})]


@pytest.mark.asyncio
async def test_lock_scope_hashed_lets_postgres_hash_the_scope() -> None:
    db = _RecordingSession()
    await lock_scope_hashed(db.as_session(), 1, "guild")
    assert db.calls == [(
        "SELECT pg_advisory_xact_lock(:namespace, hashtext(:scope))",
        {"namespace": 1, "scope": "guild"},
    )]


@pytest.mark.asyncio
async def test_lock_scope_bigint_hashes_the_scope_into_one_64_bit_key() -> None:
    db = _RecordingSession()
    await lock_scope_bigint(db.as_session(), "things:7")
    assert db.calls == [(
        "SELECT pg_advisory_xact_lock(hashtextextended(:scope, 0))",
        {"scope": "things:7"},
    )]


@pytest.mark.asyncio
@pytest.mark.parametrize("answer", [True, False])
async def test_try_lock_scope_returns_what_postgres_answers(answer: bool) -> None:
    db = _RecordingSession(answer=answer)
    assert await try_lock_scope(db.as_session(), 1, 2) is answer
    assert db.calls == [("SELECT pg_try_advisory_xact_lock(:ns, :key)", {"ns": 1, "key": 2})]


@pytest.mark.asyncio
@pytest.mark.parametrize("answer", [True, False])
async def test_is_scope_locked_reads_pg_locks_without_taking_the_lock(answer: bool) -> None:
    db = _RecordingSession(answer=answer)
    assert await is_scope_locked(db.as_session(), 1, 2) is answer
    sql, params = db.calls[0]
    assert "FROM pg_locks" in sql
    assert "pg_try_advisory" not in sql
    assert params == {"ns": 1, "key": 2}
