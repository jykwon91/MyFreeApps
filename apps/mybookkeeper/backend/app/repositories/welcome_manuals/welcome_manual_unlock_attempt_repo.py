import uuid
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.welcome_manuals.welcome_manual_unlock_attempt import (
    WelcomeManualUnlockAttempt,
)


async def get(
    db: AsyncSession,
    manual_id: uuid.UUID,
    client_network: str,
) -> WelcomeManualUnlockAttempt | None:
    """The attempt row for ``client_network`` on ``manual_id``, reloaded
    (``populate_existing``) so the count read is the committed one, not a stale
    copy in the session.

    A caller that writes must hold the manual's row lock
    (``welcome_manual_repo.get_by_share_token(..., for_update=True)``), which
    serializes every reader and writer of the manual's attempt rows, including
    the insert of a network's first row.
    """
    result = await db.execute(
        select(WelcomeManualUnlockAttempt)
        .where(
            WelcomeManualUnlockAttempt.manual_id == manual_id,
            WelcomeManualUnlockAttempt.client_network == client_network,
        )
        .execution_options(populate_existing=True)
    )
    return result.scalar_one_or_none()


async def record_failed_unlock(
    db: AsyncSession,
    manual_id: uuid.UUID,
    client_network: str,
    attempt: WelcomeManualUnlockAttempt | None,
    *,
    prior_failures: int,
    max_attempts: int,
    lockout_window_seconds: int,
    now: datetime,
) -> None:
    """Register one wrong-PIN attempt, creating the row on the network's first miss.

    ``prior_failures`` is the network's count still in force (the caller drops
    a stale one to 0). Once the count reaches ``max_attempts`` the network is
    locked out of this manual for ``lockout_window_seconds`` and the count
    resets to 0 so the next window starts clean. ``attempt`` is the row ``get``
    returned (``None`` if none), read under the same manual row lock; the
    caller has already refused a network whose lockout is still running, so a
    lockout left on the row has expired and is cleared (``delete_stale`` reads
    ``locked_until`` as the row's last activity while it is set).
    """
    if attempt is None:
        attempt = WelcomeManualUnlockAttempt(manual_id=manual_id, client_network=client_network)
        db.add(attempt)
    attempt.failed_count = prior_failures + 1
    attempt.locked_until = None
    attempt.updated_at = now
    if attempt.failed_count >= max_attempts:
        attempt.locked_until = now + timedelta(seconds=lockout_window_seconds)
        attempt.failed_count = 0
    await db.flush()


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
    every visitor afresh, so a host making one for a locked-out guest lets them in."""
    await db.execute(
        delete(WelcomeManualUnlockAttempt).where(WelcomeManualUnlockAttempt.manual_id == manual_id)
    )


async def delete_stale(db: AsyncSession, older_than: datetime) -> int:
    """Delete the rows that no longer hold anything: no lockout running past
    ``older_than`` and no miss since it. Returns how many were deleted."""
    result = await db.execute(
        delete(WelcomeManualUnlockAttempt).where(
            func.coalesce(
                WelcomeManualUnlockAttempt.locked_until, WelcomeManualUnlockAttempt.updated_at,
            ) < older_than,
        )
    )
    return result.rowcount or 0
