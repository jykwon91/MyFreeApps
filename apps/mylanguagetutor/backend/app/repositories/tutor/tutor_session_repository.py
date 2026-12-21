"""Repository for ``tutor_session``. Queries only; tenant-scoped by ``user_id``.

Every read takes ``user_id`` and filters on it -- another user's session is
indistinguishable from a missing one (callers map ``None`` to 404).
"""
from __future__ import annotations

import uuid
from datetime import datetime

from platform_shared.repositories.audited_writes import delete_rows, lock_rows
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.session_status import SessionStatus
from app.models.tutor.tutor_session import TutorSession


async def get_by_id(
    db: AsyncSession, session_id: uuid.UUID, user_id: uuid.UUID,
) -> TutorSession | None:
    result = await db.execute(
        select(TutorSession).where(
            TutorSession.id == session_id, TutorSession.user_id == user_id,
        )
    )
    return result.scalar_one_or_none()


async def get_by_id_for_update(
    db: AsyncSession, session_id: uuid.UUID, user_id: uuid.UUID,
) -> TutorSession | None:
    """Like ``get_by_id`` but row-locks the session (``SELECT ... FOR UPDATE``)
    so two turns for one session can't claim the same ``seq``."""
    result = await db.execute(
        select(TutorSession)
        .where(TutorSession.id == session_id, TutorSession.user_id == user_id)
        .with_for_update()
    )
    return result.scalar_one_or_none()


async def increment_turn_count(
    db: AsyncSession, session_id: uuid.UUID, user_id: uuid.UUID,
) -> None:
    """``turn_count + 1`` on the session read ``FOR UPDATE``, so concurrent
    turns each count: the second waits for the first's commit and reads its count."""
    for session in await lock_rows(
        db, TutorSession, TutorSession.id == session_id, TutorSession.user_id == user_id,
    ):
        session.turn_count += 1
    await db.flush()


async def list_by_user(
    db: AsyncSession, user_id: uuid.UUID, *, limit: int, offset: int,
) -> list[TutorSession]:
    """The user's sessions, newest first. ``id`` breaks created_at ties so
    pagination is stable."""
    result = await db.execute(
        select(TutorSession)
        .where(TutorSession.user_id == user_id)
        .order_by(TutorSession.created_at.desc(), TutorSession.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(result.scalars().all())


async def count_by_user(db: AsyncSession, user_id: uuid.UUID) -> int:
    result = await db.execute(
        select(func.count()).select_from(TutorSession).where(
            TutorSession.user_id == user_id,
        )
    )
    return int(result.scalar_one())


async def list_all_by_user(db: AsyncSession, user_id: uuid.UUID) -> list[TutorSession]:
    """Every session for the user, oldest first -- for the data export."""
    result = await db.execute(
        select(TutorSession)
        .where(TutorSession.user_id == user_id)
        .order_by(TutorSession.created_at, TutorSession.id)
    )
    return list(result.scalars().all())


async def create(db: AsyncSession, session: TutorSession) -> TutorSession:
    db.add(session)
    await db.flush()
    await db.refresh(session)
    return session


async def delete(db: AsyncSession, session: TutorSession) -> None:
    """Delete a session; its turns go with it via FK ON DELETE CASCADE."""
    await db.delete(session)
    await db.flush()


async def mark_ended(
    db: AsyncSession, session: TutorSession, ended_at: datetime,
) -> TutorSession:
    """Set the session ended with ``ended_at`` and reload it."""
    session.status = SessionStatus.ENDED.value
    session.ended_at = ended_at
    await db.flush()
    await db.refresh(session)
    return session


async def delete_idle_since(db: AsyncSession, cutoff: datetime, batch_size: int) -> int:
    """Hard-delete up to ``batch_size`` sessions last updated before ``cutoff``, any user and
    any status. Their turns go with them via FK ``ON DELETE CASCADE``. Returns how many went.

    Deleted through the ORM so the audit listener records each session; the turns are removed
    by the database, so no transcript text is copied into an audit row."""
    ids = (
        await db.execute(
            select(TutorSession.id)
            .where(TutorSession.updated_at < cutoff)
            .order_by(TutorSession.updated_at, TutorSession.id)
            .limit(batch_size)
        )
    ).scalars().all()
    if not ids:
        return 0
    # The cutoff is re-checked under the row lock: a session touched since the read is kept.
    deleted = await delete_rows(
        db, TutorSession, TutorSession.id.in_(ids), TutorSession.updated_at < cutoff,
    )
    return len(deleted)
