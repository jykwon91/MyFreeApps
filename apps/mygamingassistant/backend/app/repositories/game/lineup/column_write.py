"""The commit every best-effort single-pane writer shares.

A pane writer (clip, stills, localizer timestamps, technique) sets a few
lineup columns and commits them on their own, so a failure there never touches
the lineup's other columns or a sibling writer's output. The write runs in a
SAVEPOINT: a failed one rolls back only itself. A whole-transaction
``db.rollback()`` would expire every object the session has loaded, including
the sync's ``Source``, whose next read in the async session raises
``MissingGreenlet`` and aborts the sync.
"""
from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.lineup import Lineup

_LINEUP_COLUMNS = frozenset(Lineup.__table__.columns.keys())


async def commit_lineup_columns(db: AsyncSession, lineup: Lineup, **columns: object) -> Lineup:
    """Set ``columns`` on ``lineup`` and commit them; on failure change nothing and re-raise.

    The values are assigned inside the SAVEPOINT so its flush is the write that
    can fail. A failure leaves the lineup reloaded from the database (the
    SAVEPOINT's rollback expires it) and every other loaded object untouched.
    """
    unknown = columns.keys() - _LINEUP_COLUMNS
    if unknown:
        raise ValueError(f"not lineup columns: {sorted(unknown)}")
    try:
        async with db.begin_nested():
            for name, value in columns.items():
                setattr(lineup, name, value)
    except Exception:
        await db.refresh(lineup)
        raise
    try:
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    return lineup
