import uuid
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.welcome_manuals.welcome_manual_unlock_attempt import (
    WelcomeManualUnlockAttempt,
)


async def get(
    db: AsyncSession,
    manual_id: uuid.UUID,
    network_hmac: str,
    *,
    for_update: bool = False,
) -> WelcomeManualUnlockAttempt | None:
    """The attempt row for ``network_hmac`` on ``manual_id``, reloaded
    (``populate_existing``) so the counts read are the committed ones, not a
    stale copy in the session.

    A caller that writes must hold the manual's row lock
    (``welcome_manual_repo.get_by_share_token(..., for_update=True)``), which
    serializes every writer of the manual's attempt rows, including the insert
    of a network's first row, and pass ``for_update=True`` so the row itself is
    locked too, against any writer that doesn't take the manual's lock first.
    Never lock it before the manual's row: that order could deadlock.
    """
    query = (
        select(WelcomeManualUnlockAttempt)
        .where(
            WelcomeManualUnlockAttempt.manual_id == manual_id,
            WelcomeManualUnlockAttempt.network_hmac == network_hmac,
        )
        .execution_options(populate_existing=True)
    )
    if for_update:
        query = query.with_for_update()
    result = await db.execute(query)
    return result.scalar_one_or_none()


async def record_failed_unlock(
    db: AsyncSession,
    manual_id: uuid.UUID,
    network_hmac: str,
    attempt: WelcomeManualUnlockAttempt | None,
    *,
    prior_failures: int,
    max_attempts: int,
    lockout_window_seconds: int,
    now: datetime,
) -> bool:
    """Register one wrong-PIN attempt, creating the row on the network's first
    miss. Returns True when this miss locked the network out.

    ``misses_since_success`` always goes up by one. ``prior_failures`` is the
    network's lockout count still in force (the caller drops a stale one to 0);
    once that count reaches ``max_attempts`` the network is locked out of this
    manual for ``lockout_window_seconds`` and the count resets to 0 so the next
    window starts clean. ``attempt`` is the row ``get`` returned (``None`` if
    none), read under the same manual row lock; the caller has already refused
    a network whose lockout is still running, so a lockout left on the row has
    expired and is cleared.
    """
    if attempt is None:
        attempt = WelcomeManualUnlockAttempt(
            manual_id=manual_id, network_hmac=network_hmac, misses_since_success=0,
        )
        db.add(attempt)
    attempt.misses_since_success += 1
    attempt.failed_count = prior_failures + 1
    attempt.locked_until = None
    attempt.updated_at = now
    locked = attempt.failed_count >= max_attempts
    if locked:
        attempt.locked_until = now + timedelta(seconds=lockout_window_seconds)
        attempt.failed_count = 0
    await db.flush()
    return locked


async def reset_unlock_state(
    db: AsyncSession,
    attempt: WelcomeManualUnlockAttempt | None,
) -> None:
    """Forget the network's failures after a successful unlock, so reopening the
    guide with the right PIN never accumulates toward a lockout. No-op when
    there is no row, which is the common repeat-visit path."""
    if attempt is None:
        return
    await db.delete(attempt)
    await db.flush()


async def delete_for_manual(db: AsyncSession, manual_id: uuid.UUID) -> None:
    """Drop every network's attempts on ``manual_id``: a new PIN or link starts
    every visitor afresh, so a host making one for a locked-out guest lets them
    in; a deleted manual keeps none. The caller holds the manual's row lock (or
    has just updated the row), so the lock order stays manual first."""
    await db.execute(
        delete(WelcomeManualUnlockAttempt).where(WelcomeManualUnlockAttempt.manual_id == manual_id)
    )
