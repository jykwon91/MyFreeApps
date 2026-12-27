"""Deliver a planned raid notification to Discord without posting it twice.

A plan is one or more payloads: a ready check that mentions many players
spills into several messages.  Each payload is a *chunk*, and chunk ``i`` of a
row always carries the nonce ``nonce(row id, i)`` with ``enforce_nonce``.

Per chunk, in this order:

1. ``start_send`` (its own transaction) re-locks the row, stamps
   ``send_started_at`` (kept from an earlier in-doubt attempt) and renews the
   claim.  The chunk to send is ``len(delivered_message_ids)``, so a retry
   never re-sends a chunk already delivered.
2. The Discord call.
3. A middle chunk's message id is stored in its own transaction; the last
   chunk's id comes back in ``Sent`` and the worker stores it in the same
   transaction that sets ``sent_at``.

A crash or failed bookkeeping between 2 and 3 leaves ``send_started_at`` set:
the message may be in the channel.  ``claim_due`` hands the row out again once
``SEND_LEASE`` has passed, and step 1 decides:

* Within ``NONCE_DEDUPE_WINDOW`` of the first attempt, send again with the
  same nonce.  Discord checks a nonce "for uniqueness in the past few minutes"
  and returns the message it already made, so nothing is posted twice.
* Later than that the nonce no longer protects a retry, and Discord can't look
  a message up by nonce, so the row is closed as ``DeliveryUnknown`` and logged
  at ERROR.  A second role ping to the whole guild is worse than one missed
  reminder, which the log makes visible.

Discord doesn't publish the window's length: two minutes is an ASSUMPTION,
not yet probed against the real API.  The retry timing that must fit inside
it is worked out in ``app.core.raid_delivery_constants``.

Each retry plans the message again from the DB, so a roster change between
attempts can shift who falls in a later chunk; and a raid whose ready check
is moved gets a new row (new nonce).  Both predate this bookkeeping.
"""
from __future__ import annotations

import logging
import uuid
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Any, Final

import httpx

from app.core.raid_delivery_constants import NONCE_DEDUPE_WINDOW
from app.models.wow.wow_raid_notification import WowRaidNotification
from app.repositories.wow import wow_raid_notification_delivery_repo
from app.services.discord import rest
from app.services.wow.raid_notification_outcomes import DeliveryUnknown, Outcome, Sent, Skipped
from app.services.wow.raid_sweeps import Clock, SessionScope

logger = logging.getLogger(__name__)

NONCE_LEN: Final = 25
MAX_CHUNKS: Final = 100  # the nonce's two-digit chunk suffix

SendOne = Callable[[dict[str, Any]], Awaitable[dict[str, Any]]]

# Errors raised before the request left this machine: nothing can have been posted.
_NEVER_SENT: Final = (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout)


def nonce(notification_id: uuid.UUID, index: int) -> str:
    """Stable per (notification, chunk) so Discord drops a retried duplicate."""
    if not 0 <= index < MAX_CHUNKS:
        raise ValueError(f"chunk index {index} doesn't fit the 25-character nonce")
    suffix = f"{index:02d}"
    return f"{notification_id.hex[: NONCE_LEN - len(suffix)]}{suffix}"


def request_never_sent(exc: httpx.HTTPError) -> bool:
    """Whether *exc* proves the request never reached Discord."""
    return isinstance(exc, _NEVER_SENT)


async def deliver(
    scope: SessionScope,
    notification_id: uuid.UUID,
    payloads: list[dict[str, Any]],
    send: SendOne,
    clock: Clock,
) -> Outcome:
    """Send every chunk not yet delivered; Discord errors propagate to the caller."""
    if len(payloads) > MAX_CHUNKS:  # before any stamp: nothing is in doubt yet
        raise ValueError(f"{len(payloads)} chunks don't fit the nonce's chunk suffix")
    while True:
        now = clock()
        async with scope() as db:
            row = await wow_raid_notification_delivery_repo.get_for_update(db, notification_id)
            step = _next_chunk(row, now, len(payloads))
            if row is not None and isinstance(step, int):
                await wow_raid_notification_delivery_repo.start_send(db, row, now=now)
        if not isinstance(step, int):
            return step
        body = {**payloads[step], "nonce": nonce(notification_id, step), "enforce_nonce": True}
        message = await rest.bounded(send(body))
        message_id = str(message["id"])
        if step == len(payloads) - 1:
            return Sent(detail=f"{len(payloads)} message(s)", delivered=(step, message_id))
        async with scope() as db:
            row = await wow_raid_notification_delivery_repo.get_for_update(db, notification_id)
            if row is None:
                return Skipped("row deleted mid-send")
            await wow_raid_notification_delivery_repo.record_delivered(db, row, index=step, message_id=message_id)


def _next_chunk(row: WowRaidNotification | None, now: datetime, chunks: int) -> int | Outcome:
    """The chunk to send next, or the outcome that ends this delivery."""
    if row is None:
        return Skipped("row deleted mid-send")
    if row.sent_at is not None:
        return Sent(detail="already recorded by another run")
    index = len(row.delivered_message_ids)
    if index >= chunks:  # the re-planned message is shorter than what went out
        return Sent(detail=f"{chunks} message(s)")
    started = row.send_started_at
    if started is not None and now - started > NONCE_DEDUPE_WINDOW:
        logger.warning(
            "raid_notifications: delivery unknown, not re-sending id=%s kind=%s event=%s chunk=%d attempted_at=%s",
            row.id, row.kind, row.event_id, index, started.isoformat(),
        )
        return DeliveryUnknown(f"{wow_raid_notification_delivery_repo.DELIVERY_UNKNOWN_PREFIX} chunk {index} attempted {started.isoformat()}")
    return index
