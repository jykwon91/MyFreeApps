"""Transaction-scoped Postgres advisory locks in the two-int form ``(namespace, key)``.

Every lock key is part of a deployed contract: while old and new code run side by
side, the same scope must map to the same ``(namespace, key)``. Changing a derivation
here is a breaking change for every caller.
"""
from __future__ import annotations

import zlib

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


def lock_int(data: bytes) -> int:
    """A non-negative 31-bit int (fits Postgres ``int4``) from ``data``: namespace or key."""
    return zlib.crc32(data) & 0x7FFFFFFF


async def lock_scope(db: AsyncSession, namespace: int, key: int) -> None:
    """Wait for, then hold until the transaction ends, the lock ``(namespace, key)``."""
    await db.execute(text("SELECT pg_advisory_xact_lock(:ns, :key)"), {"ns": namespace, "key": key})


async def lock_scope_hashed(db: AsyncSession, namespace: int, scope: str) -> None:
    """As :func:`lock_scope`, with Postgres' ``hashtext(scope)`` as the key."""
    await db.execute(
        text("SELECT pg_advisory_xact_lock(:namespace, hashtext(:scope))"),
        {"namespace": namespace, "scope": scope},
    )


async def lock_scope_bigint(db: AsyncSession, scope: str) -> None:
    """Wait for, then hold until the transaction ends, the one-bigint lock on ``scope``.

    The key is Postgres' ``hashtextextended(scope, 0)``, a 64-bit hash, so there is no
    namespace: put it in the scope string (``"<what>:<id>"``). It never collides with a
    two-int lock, which Postgres keeps in a separate key space.
    """
    await db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:scope, 0))"), {"scope": scope})


async def try_lock_scope(db: AsyncSession, namespace: int, key: int) -> bool:
    """Take ``(namespace, key)`` for the rest of the transaction; False when another session holds it."""
    result = await db.execute(
        text("SELECT pg_try_advisory_xact_lock(:ns, :key)"), {"ns": namespace, "key": key},
    )
    return bool(result.scalar_one())


async def is_scope_locked(db: AsyncSession, namespace: int, key: int) -> bool:
    """True while a session holds ``(namespace, key)``. Reads ``pg_locks``, so looking never takes the lock."""
    result = await db.execute(
        text(
            "SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND granted "
            "AND classid = CAST(:ns AS oid) AND objid = CAST(:key AS oid) AND objsubid = 2)"
        ),
        {"ns": namespace, "key": key},
    )
    return bool(result.scalar_one())
