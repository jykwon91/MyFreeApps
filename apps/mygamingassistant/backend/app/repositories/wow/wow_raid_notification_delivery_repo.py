"""Claiming and settling ``wow_raid_notification`` rows — the worker's outbox state.

Standalone async functions; the caller owns the transaction.  Scheduling and
the fan-out queries live in ``wow_raid_notification_repo``.

Per claimed row (see raid_notification_worker / raid_notification_delivery):
  1. claim_due()          — atomically claim a batch using SKIP LOCKED
  2. start_send() before each Discord message, record_delivered() after a
     middle chunk
  3. mark_sent() / mark_failed() / mark_skipped() / mark_undeliverable() /
     mark_delivery_unknown() / defer() — bookkeeping (re-load the row with
     get_for_update() first: a cancel may have deleted it mid-flight)
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import CTE, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.raid_delivery_constants import IN_DOUBT_RETRY_DELAY, SEND_LEASE
from app.models.wow.wow_raid_notification import MAX_ATTEMPTS, WowRaidNotification

# How long a worker may hold a claim before another worker can reclaim the row.
_STALE_CLAIM_MINUTES: int = 10

# Retry backoff after a failed attempt: 1, 2, 4, 8 … minutes, capped.
_BACKOFF_BASE_MINUTES: int = 1
_BACKOFF_CAP_MINUTES: int = 30

_SKIPPED_PREFIX: str = "skipped:"
DELIVERY_UNKNOWN_PREFIX: str = "delivery_unknown:"


def backoff_delay(attempts: int) -> timedelta:
    """Delay before the retry that follows failed attempt number ``attempts``."""
    exponent = max(attempts - 1, 0)
    minutes = min(_BACKOFF_BASE_MINUTES * (2**exponent), _BACKOFF_CAP_MINUTES)
    return timedelta(minutes=minutes)


async def claim_due(
    db: AsyncSession,
    *,
    now: datetime,
    limit: int = 50,
) -> list[WowRaidNotification]:
    """Atomically claim up to *limit* due, unclaimed notifications.

    Uses a CTE with SELECT … FOR UPDATE SKIP LOCKED to avoid concurrent
    workers claiming the same rows.  A previously claimed row whose
    ``claimed_at`` is older than _STALE_CLAIM_MINUTES (and still unsent)
    is treated as abandoned and reclaimed — after only SEND_LEASE when a send
    was in flight, so the delivery check runs while the nonce still dedupes.

    Sets ``claimed_at = now`` on claimed rows.  Returns the claimed rows.
    """
    stale_cutoff = now - timedelta(minutes=_STALE_CLAIM_MINUTES)
    send_cutoff = now - SEND_LEASE

    # CTE: select IDs to claim with SKIP LOCKED.
    cte: CTE = (
        select(WowRaidNotification.id)
        .where(
            WowRaidNotification.sent_at.is_(None),
            WowRaidNotification.due_at <= now,
            WowRaidNotification.attempts < MAX_ATTEMPTS,
        )
        .filter(
            # Not held back by a retry backoff / fallback wait.
            (WowRaidNotification.next_attempt_at.is_(None))
            | (WowRaidNotification.next_attempt_at <= now)
        )
        .filter(
            # Unclaimed or stale claim
            (WowRaidNotification.claimed_at.is_(None))
            | (WowRaidNotification.claimed_at < stale_cutoff)
            | (
                WowRaidNotification.send_started_at.is_not(None)
                & (WowRaidNotification.claimed_at < send_cutoff)
            )
        )
        .order_by(WowRaidNotification.due_at)
        .limit(limit)
        .with_for_update(skip_locked=True)
        .cte("claimable")
    )

    stmt = (
        update(WowRaidNotification)
        .where(WowRaidNotification.id.in_(select(cte.c.id)))
        .values(claimed_at=now)
        .returning(WowRaidNotification)
    )
    result = await db.execute(stmt)
    await db.flush()
    return list(result.scalars().all())


def _close(notification: WowRaidNotification) -> None:
    """Take the row out of the pending queue for good."""
    notification.sent_at = datetime.now(timezone.utc)
    notification.claimed_at = None
    notification.send_started_at = None


def _append_delivered(notification: WowRaidNotification, *, index: int, message_id: str) -> None:
    # Another worker may have recorded this chunk already (same nonce, same
    # message) and be sending the next one: leave its marker alone then.
    if len(notification.delivered_message_ids) == index:
        notification.delivered_message_ids = [*notification.delivered_message_ids, message_id]
        notification.send_started_at = None


async def start_send(
    db: AsyncSession, notification: WowRaidNotification, *, now: datetime
) -> WowRaidNotification:
    """Mark a send as in flight just before the Discord call; renews the claim.

    ``send_started_at`` keeps the time of the first attempt at this chunk: the
    nonce dedupe window runs from when Discord may have made the message.
    Both columns get the same *now*, so ``send_started_at == claimed_at``
    means this attempt is the first at the chunk (see mark_failed).  That
    holds because the caller reads the clock once per chunk, for this call.
    """
    if notification.send_started_at is None:
        notification.send_started_at = now
    notification.claimed_at = now
    await db.flush()
    return notification


async def record_delivered(
    db: AsyncSession, notification: WowRaidNotification, *, index: int, message_id: str
) -> WowRaidNotification:
    """Store the message id of chunk *index* and clear the in-flight marker."""
    _append_delivered(notification, index=index, message_id=message_id)
    await db.flush()
    return notification


async def mark_sent(
    db: AsyncSession,
    notification: WowRaidNotification,
    *,
    delivered: tuple[int, str] | None = None,
) -> WowRaidNotification:
    """Mark a notification as sent, storing the last chunk's (index, message id)."""
    if delivered is not None:
        index, message_id = delivered
        _append_delivered(notification, index=index, message_id=message_id)
    _close(notification)
    await db.flush()
    return notification


async def mark_failed(
    db: AsyncSession,
    notification: WowRaidNotification,
    *,
    error: str,
    now: datetime | None = None,
    in_doubt: bool = False,
    retry_after: timedelta | None = None,
) -> WowRaidNotification:
    """Increment attempt count, store the error and back off before the retry.

    *in_doubt* means Discord may have made the message (a timeout).  The row
    stays in doubt — ``send_started_at`` kept, retried after
    IN_DOUBT_RETRY_DELAY so the same nonce still dedupes — when this attempt
    is in doubt or an earlier one was (the marker predates this attempt's
    claim: a clear refusal now says nothing about the earlier request).
    Otherwise the marker is cleared and the retry waits the backoff.

    *retry_after* is Discord's own wait after a 429 that provably sent nothing:
    the retry waits at least that long (never less than the delay above).

    When attempts reaches MAX_ATTEMPTS the row is given up on: sent_at is
    set to the current time so claim_due no longer picks it up, and
    last_error records why — as ``delivery_unknown`` while a send is in doubt.
    """
    moment = now or datetime.now(timezone.utc)
    started = notification.send_started_at
    earlier_doubt = started is not None and started != notification.claimed_at
    notification.attempts += 1
    notification.last_error = error
    notification.claimed_at = None
    if started is not None and (in_doubt or earlier_doubt):
        notification.next_attempt_at = moment + IN_DOUBT_RETRY_DELAY
    else:
        notification.send_started_at = None
        notification.next_attempt_at = moment + backoff_delay(notification.attempts)
    if retry_after is not None:
        notification.next_attempt_at = max(notification.next_attempt_at, moment + retry_after)
    if notification.attempts >= MAX_ATTEMPTS:
        # Give up — mark as sent so the row leaves the pending queue.
        if notification.send_started_at is not None:
            notification.last_error = (
                f"{DELIVERY_UNKNOWN_PREFIX} gave up after {notification.attempts} attempts, last {error}"
            )
        _close(notification)
    await db.flush()
    return notification


async def mark_skipped(
    db: AsyncSession, notification: WowRaidNotification, *, reason: str
) -> WowRaidNotification:
    """Close a row without sending (event cancelled, raid started, too late…)."""
    if notification.send_started_at is not None:
        reason = f"{reason} (an earlier send may have been delivered)"
    _close(notification)
    notification.last_error = f"{_SKIPPED_PREFIX} {reason}"
    await db.flush()
    return notification


async def mark_undeliverable(
    db: AsyncSession, notification: WowRaidNotification, *, error: str
) -> WowRaidNotification:
    """Close a row Discord permanently refused (e.g. 50007) — no retry."""
    notification.attempts += 1
    _close(notification)
    notification.last_error = error
    await db.flush()
    return notification


async def mark_delivery_unknown(
    db: AsyncSession, notification: WowRaidNotification, *, error: str
) -> WowRaidNotification:
    """Close a row whose last send may or may not have reached Discord.

    Used once the nonce can no longer dedupe a retry: sending again could post
    the message twice, so the row is given up (at most once) with *error*.
    """
    _close(notification)
    notification.last_error = error
    await db.flush()
    return notification


async def defer(
    db: AsyncSession, notification: WowRaidNotification, *, until: datetime
) -> WowRaidNotification:
    """Release the claim and hold the row back until *until* (no attempt used)."""
    notification.claimed_at = None
    notification.next_attempt_at = until
    await db.flush()
    return notification


async def get_for_update(
    db: AsyncSession, notification_id: uuid.UUID
) -> WowRaidNotification | None:
    """Re-load a claimed row with a row lock; None if a cancel deleted it."""
    result = await db.execute(
        select(WowRaidNotification)
        .where(WowRaidNotification.id == notification_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    return result.scalar_one_or_none()
