"""One write, committed on its own, that a failure cannot spread past.

The body runs in a SAVEPOINT, so a write that fails (a constraint, an over-long value, an
unbindable id) rolls back only itself. A whole-transaction ``db.rollback()`` would expire every
object the session has loaded, including the sync's ``Source``, whose next read in the async
session raises ``MissingGreenlet`` and aborts the sync.
"""
from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


@asynccontextmanager
async def committed_savepoint(db: AsyncSession, *touched: object) -> AsyncIterator[None]:
    """Run the ``async with`` body in a SAVEPOINT, then commit.

    ``touched`` are the loaded objects the body changes: a failed body expires them (the
    SAVEPOINT's rollback), so each is reloaded from the database before the error is re-raised.
    A reload that itself fails is logged and never replaces the write's error. A failed commit
    has already lost the transaction, so it is the one case that rolls back the whole session.
    """
    try:
        async with db.begin_nested():
            yield
    except Exception:
        for obj in touched:
            try:
                await db.refresh(obj)
            except Exception:
                logger.warning("Could not reload %r after a failed write", obj, exc_info=True)
        raise
    try:
        await db.commit()
    except Exception:
        await db.rollback()
        raise
