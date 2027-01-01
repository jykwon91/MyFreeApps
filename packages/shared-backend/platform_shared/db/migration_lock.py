"""Run an Alembic migration under a session-level Postgres advisory lock.

Every app's ``alembic/env.py`` calls :func:`run_migrations_locked`, so two deploys
migrating at once queue instead of racing.
"""
from __future__ import annotations

from collections.abc import Callable

from sqlalchemy import text
from sqlalchemy.engine import Connection


def run_migrations_locked(connection: Connection, lock_id: int, run: Callable[[], None]) -> None:
    """Hold advisory lock ``lock_id`` on ``connection`` while ``run`` migrates it.

    When ``run`` fails, its transaction is aborted and Postgres refuses every further
    statement on the connection, the unlock included. The unlock would then raise
    ``InFailedSQLTransactionError`` from the ``finally`` and replace the migration's own
    error, which only reached the server log. So a failure rolls back first, and the
    unlock runs in a fresh transaction. A success commits first too: the lock is a
    session lock, so the unlock takes effect at once, and unlocking before the commit
    would let a second deploy take the lock while this one's migration is still
    uncommitted.
    """
    connection.execute(text("SELECT pg_advisory_lock(:lock_id)"), {"lock_id": lock_id})
    try:
        run()
        connection.commit()
    except BaseException:
        connection.rollback()
        raise
    finally:
        connection.execute(text("SELECT pg_advisory_unlock(:lock_id)"), {"lock_id": lock_id})
