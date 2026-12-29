"""The raid notification worker's sweep queries over ``wow_raid_event`` (``raid_sweeps``).

Each takes one raid at a time so a worker's time budget, or a failing raid, leaves the rest for the next tick.
Standalone async functions; the caller owns the transaction.
"""
from __future__ import annotations

import uuid
from collections.abc import Collection
from datetime import datetime
from typing import Final

from platform_shared.db.advisory_lock import lock_int, try_lock_scope
from sqlalchemy import ColumnElement, Interval, literal_column, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.wow.wow_raid_event import WowRaidEvent
from app.repositories.wow import wow_raid_event_repo

# A sign-up deadline is stored in minutes: it falls at starts_at - minutes * this.
_MINUTE: Final = literal_column("interval '1 minute'", Interval())

# Advisory-lock namespace of the finished-post render: a deployed contract (see ``platform_shared.db.advisory_lock``).
_FINISHED_RENDER_LOCK_NAMESPACE: Final = lock_int(b"wow_raid_event.finished_render")


async def next_unrendered_finished(
    db: AsyncSession, now: datetime, *, completed_after: datetime, skip: Collection[uuid.UUID]
) -> uuid.UUID | None:
    """The id of the earliest started, completed raid whose post isn't shown as finished yet and whose row last
    changed after *completed_after* (completing it is the last change before its first render, so this is "completed
    since": a raid completed late, after an outage or a fixed poison row, still gets its attempts).

    Not row-locked (see :func:`claim_finished_render`).  *skip* holds the raids this run already tried, so one whose
    edit keeps failing doesn't block the raids behind it.
    """
    result = await db.execute(
        select(WowRaidEvent.id)
        .where(
            WowRaidEvent.status == "completed",
            WowRaidEvent.finished_rendered_at.is_(None),
            WowRaidEvent.starts_at <= now,
            WowRaidEvent.updated_at > completed_after,
            WowRaidEvent.id.not_in(skip),
        )
        .order_by(WowRaidEvent.starts_at, WowRaidEvent.id)
        .limit(1)
    )
    return result.scalar_one_or_none()


async def claim_finished_render(db: AsyncSession, event_id: uuid.UUID) -> bool:
    """Claim a raid's finished-post render until the transaction ends; False when it isn't ours to do.

    Not ours: another worker holds the claim, or it stamped the raid between this run's pick and now.  An advisory
    lock, not the row's: the render runs for as long as Discord takes, and a refresh that finds its post deleted
    takes the row lock itself, which a held row lock would deadlock.
    """
    if not await try_lock_scope(db, _FINISHED_RENDER_LOCK_NAMESPACE, lock_int(event_id.bytes)):
        return False
    result = await db.execute(select(WowRaidEvent.finished_rendered_at).where(WowRaidEvent.id == event_id))
    return result.one_or_none() == (None,)


async def set_finished_rendered(db: AsyncSession, event_id: uuid.UUID, at: datetime) -> None:
    """Stamp when the post was shown as finished; a raid deleted meanwhile, or already stamped, is left."""
    event = await wow_raid_event_repo.get_for_update(db, event_id)
    if event is not None and event.finished_rendered_at is None:
        event.finished_rendered_at = at
        await db.flush()


async def lock_complete_due(
    db: AsyncSession, *, started_before: datetime, skip: Collection[uuid.UUID] = ()
) -> WowRaidEvent | None:
    """The soonest ``scheduled`` raid that started before *started_before*; row-locked.

    The notification worker's completion sweep (``raid_sweeps``) takes them one at a time, so a
    raid the run's time budget cuts off stays ``scheduled`` for the next tick instead of being
    completed with its post still showing it as started.  *skip* holds the raids that failed to complete
    this run, so one bad row doesn't block the raids behind it.
    """
    return await _lock_first_scheduled(db, WowRaidEvent.starts_at < started_before, WowRaidEvent.id.not_in(skip))


async def lock_deadline_due(db: AsyncSession, now: datetime) -> WowRaidEvent | None:
    """The soonest scheduled raid whose sign-up deadline has passed unapplied, before its start; row-locked.

    The notification worker's deadline sweep (``raid_sweeps``) takes them one at a time.
    """
    deadline = WowRaidEvent.starts_at - WowRaidEvent.signup_deadline_minutes * _MINUTE
    return await _lock_first_scheduled(
        db,
        WowRaidEvent.signup_deadline_minutes.is_not(None),
        WowRaidEvent.deadline_applied_at.is_(None),
        WowRaidEvent.starts_at > now,
        deadline <= now,
    )


async def lock_start_due(db: AsyncSession, now: datetime) -> WowRaidEvent | None:
    """The soonest scheduled raid that has started but whose post isn't shown as started yet; row-locked."""
    return await _lock_first_scheduled(db, WowRaidEvent.start_applied_at.is_(None), WowRaidEvent.starts_at <= now)


async def _lock_first_scheduled(db: AsyncSession, *where: ColumnElement[bool]) -> WowRaidEvent | None:
    """The soonest-starting ``scheduled`` event matching *where* (ties by id), FOR UPDATE SKIP LOCKED.

    A row another transaction holds (a sign-up, another worker) is skipped and
    taken on a later tick.  ``populate_existing`` refreshes a loaded instance.
    """
    result = await db.execute(
        select(WowRaidEvent)
        .where(WowRaidEvent.status == "scheduled", *where)
        .order_by(WowRaidEvent.starts_at, WowRaidEvent.id)
        .limit(1)
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    )
    return result.scalar_one_or_none()


async def lock_attendance_due(db: AsyncSession, now: datetime) -> WowRaidEvent | None:
    """The earliest completed raid whose attendance isn't recorded yet (ties by id), FOR UPDATE SKIP LOCKED.

    The notification worker's attendance sweep (``raid_sweeps``) takes them one at a time.  Like every
    sweep's lock it only sees raids due by *now* (here: started by then).
    """
    result = await db.execute(
        select(WowRaidEvent)
        .where(
            WowRaidEvent.status == "completed",
            WowRaidEvent.attendance_recorded_at.is_(None),
            WowRaidEvent.starts_at <= now,
        )
        .order_by(WowRaidEvent.starts_at, WowRaidEvent.id)
        .limit(1)
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    )
    return result.scalar_one_or_none()
