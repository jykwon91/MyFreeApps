"""Raid sweeps — the notification worker's per-tick steps before any claim.

``raid_notification_worker.process_due_notifications`` calls
:func:`run_before_claims` once per run, after its ``DISCORD_ENABLED`` check.
Each step has its own try/except: a failure is logged and ends that step for
this tick, and the outbox drains as usual.

1. **Deadline sweep.**  Sign-ups refuse from the deadline's second by the
   clock (``raid_deadline.deadline_due``); this records it.  Up to
   ``SWEEP_CAP`` raids a tick, soonest first, one transaction each: the row
   is taken with SKIP LOCKED, ``apply_deadline`` re-checks it under the
   lock, and the stamp (``deadline_applied_at``) lands with the close.
   After the commit the post is greyed and the leader DMed (unless they've
   opted out of DMs).  A raid its leader had closed is only stamped.  A raid
   short of its minimum sign-ups is cancelled instead
   (``raid_advanced_service.cancel_if_short``): its post, channel line and
   DMs — to everyone on it and its leader — replace the close's.
2. **Start sweep.**  A raid past its start has its post re-rendered once as
   started (``start_applied_at``): grey, every button off, the bot's pin
   undone.  No DMs.  Sign-ups still open close here, so a raid short of its
   minimum is cancelled as at the deadline.
3. **Completion.**  A ``scheduled`` raid ``COMPLETE_AFTER`` past its start is
   marked ``completed`` (``wow_raid_sweep_repo.lock_complete_due``), one raid at a
   time, then its post is re-rendered as finished (step 3b).  A raid the run's
   time budget cuts off stays ``scheduled`` for the next tick.  A raid whose
   completion raises is skipped for the rest of the run, so it can't starve the
   raids behind it.
3b. **Finished posts.**  Each completed raid whose post isn't shown as finished
   (``finished_rendered_at`` null) is re-rendered, and stamped only once Discord
   took the edit or there is nothing left to edit (``raid_publisher.refresh_public_message``
   returns True: a refusal retrying can't change, such as a removed bot or a deleted
   channel, is logged once and stamped).  A crash between step 3's commit and the edit,
   or a timeout, 5xx or 429, is tried again next tick, logged at INFO.  A per-raid
   advisory lock (``claim_finished_render``) keeps two workers off the same post.  A raid
   whose edit fails (or raises) is passed over for the rest of the run, so it never holds
   up the raids behind it, and the step ends after ``FINISHED_RENDER_BUDGET`` seconds, so
   a Discord outage doesn't spend the run's time before the database-only steps below.  Raids
   completed more than ``FINISHED_RENDER_WINDOW`` ago are given up on.
4. **Post deletion.**  A completed or cancelled raid whose leader set its post
   to go (Raid: Edit → Advanced → Delete the post) has it deleted that long
   after its end, once: the stamp (``post_deleted_at``) lands first, the
   DELETE follows the commit, and a post already gone counts as done.  The
   raid row stays.
5. **Attendance.**  Each completed raid not yet recorded has its sign-ups
   frozen as its attendance (``raid_attendance_service.record``), so a raid
   completed this tick is recorded this tick.  One transaction each, taken
   with SKIP LOCKED; the stamp (``attendance_recorded_at``) lands with the
   rows.  No Discord calls.
6. **Late consumables DMs.**  Players eligible after their raid's round opened
   get a DM row (``raid_consumables_round.schedule_late_dms``).
7. **Repeats.**  Each repeat due posts its next raid
   (``raid_repeat_publisher.post_next``), one transaction each, at most one
   raid per repeat a tick; its Discord event, thread and pin follow after the
   commit (``raid_extras.sync``, ``raid_pin.sync``).  A post Discord refused
   stops that repeat and DMs its creator; one it didn't answer is tried again
   next tick.  Last, because it waits on Discord while holding the repeat.

The sweeps write the new columns and ``closed_at``, never ``status`` —
except the minimum's cancel — and run before completion, so after downtime
a raid already past it is still greyed first.  A refresh or DM that fails
after the commit isn't retried: the post catches up on its next refresh,
and the DM goes out at most once.  With two workers, SKIP LOCKED and the
stamps mean one refresh and at most one DM per raid.
"""
from __future__ import annotations

import asyncio
import functools
import logging
import time
import uuid
from collections.abc import Awaitable, Callable
from contextlib import AbstractAsyncContextManager
from datetime import datetime, timedelta
from typing import Final

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.wow.wow_raid_event import WowRaidEvent
from app.models.wow.wow_raid_guild import WowRaidGuild
from app.repositories.wow import wow_raid_advanced_repo, wow_raid_event_repo, wow_raid_guild_repo, wow_raid_sweep_repo
from app.services.discord import raid_deadline_copy, raid_extras, raid_pin, raid_publisher, raid_repeat_publisher, rest
from app.services.wow import raid_advanced_service, raid_attendance_service, raid_consumables_round, raid_event_service
from app.services.wow.raid_deadline import COMPLETE_AFTER
from app.services.wow.raid_details import leader_id
from app.services.wow.raid_extras_rules import DEFAULT_LENGTH
from app.services.wow.raid_notification_outcomes import RunStats

logger = logging.getLogger(__name__)

# The most raids each sweep takes a tick; the rest wait for the next.
SWEEP_CAP: Final = 25

# A raid completed longer ago than this is no longer retried when its post can't be edited.
FINISHED_RENDER_WINDOW: Final = timedelta(days=3)
# Seconds a run spends re-rendering finished posts (a failing edit can wait out the REST timeout).
FINISHED_RENDER_BUDGET: Final = 60.0

SessionScope = Callable[[], AbstractAsyncContextManager[AsyncSession]]
Clock = Callable[[], datetime]
# One raid's turn in a sweep: False when no raid is waiting.
_Step = Callable[[SessionScope, datetime, RunStats], Awaitable[bool]]


async def run_before_claims(scope: SessionScope, clock: Clock, stats: RunStats, *, stop_at: float) -> None:
    """Run every step once, in order, tallying into *stats*.  Never raises.

    ``stop_at`` is the run's time budget on the event loop's clock
    (``loop.time()``); a step that loops over raids stops there.
    """
    try:
        await _sweep(_close_one, scope, clock, stats, stop_at)
    except Exception:
        logger.exception("raid_notifications: the sign-up deadline sweep failed")

    try:
        await _sweep(_start_one, scope, clock, stats, stop_at)
    except Exception:
        logger.exception("raid_notifications: the start sweep failed")

    try:
        await _sweep(functools.partial(_complete_one, failed=set()), scope, clock, stats, stop_at)
    except Exception:
        logger.exception("raid_notifications: completing finished raids failed")

    try:
        await _sweep(functools.partial(_render_finished_one, tried=set(), give_up_at=_monotonic() + FINISHED_RENDER_BUDGET), scope, clock, stats, stop_at)
    except Exception:
        logger.exception("raid_notifications: showing finished raids' posts as finished failed")

    try:
        await _sweep(_delete_post_one, scope, clock, stats, stop_at)
    except Exception:
        logger.exception("raid_notifications: deleting finished raids' posts failed")

    try:
        await _sweep(_record_one, scope, clock, stats, stop_at)
    except Exception:
        logger.exception("raid_notifications: recording attendance failed")

    try:
        async with scope() as db:
            stats.late_dms = await raid_consumables_round.schedule_late_dms(db, clock())
    except Exception:
        logger.exception("raid_notifications: scheduling late consumables DMs failed")

    try:
        await _sweep(functools.partial(_repeat_one, posted=set()), scope, clock, stats, stop_at)
    except Exception:
        logger.exception("raid_notifications: posting repeating raids failed")


async def _sweep(step: _Step, scope: SessionScope, clock: Clock, stats: RunStats, stop_at: float) -> None:
    """Take raids one at a time until none is waiting, ``SWEEP_CAP`` are done or the time is up."""
    loop = asyncio.get_running_loop()
    for _ in range(SWEEP_CAP):
        if loop.time() >= stop_at or not await step(scope, clock(), stats):
            return


async def _complete_one(scope: SessionScope, now: datetime, stats: RunStats, *, failed: set[uuid.UUID]) -> bool:
    """Mark one raid ``COMPLETE_AFTER`` past its start completed; its post is shown as finished by the next step.

    *failed* holds the raids whose completion raised this run: they are passed over, the error logged.
    """
    event_id: uuid.UUID | None = None
    try:
        async with scope() as db:
            event = await wow_raid_sweep_repo.lock_complete_due(db, started_before=now - COMPLETE_AFTER, skip=failed)
            if event is None:
                return False
            event_id = event.id
            await wow_raid_event_repo.mark_completed(db, event)
    except Exception:
        if event_id is None:
            raise
        failed.add(event_id)
        logger.exception("raid_notifications: completing raid %s failed; skipping it this run", event_id)
        return True
    stats.completed_events += 1
    return True


def _monotonic() -> float:
    return time.monotonic()


async def _render_finished_one(
    scope: SessionScope, now: datetime, stats: RunStats, *, tried: set[uuid.UUID], give_up_at: float
) -> bool:
    """Show one completed raid's post as finished, then stamp it.

    *tried* holds this run's attempts, landed or not: a raid is attempted once a run, so one that keeps failing
    (or raising) never holds up the raids behind it.  The step ends at *give_up_at* (a ``_monotonic`` time).  One
    transaction holds the raid's render claim across the edit (another worker's claim means the raid is theirs
    this tick), and the stamp lands in it.
    """
    if _monotonic() >= give_up_at:
        logger.info("raid_notifications: finished-post edits used their %.0f s; the rest wait for the next run", FINISHED_RENDER_BUDGET)
        return False
    async with scope() as db:
        event_id = await wow_raid_sweep_repo.next_unrendered_finished(
            db, now, completed_after=now - FINISHED_RENDER_WINDOW, skip=tried
        )
        if event_id is None:
            return False
        tried.add(event_id)
        if not await wow_raid_sweep_repo.claim_finished_render(db, event_id):
            return True
        try:
            landed = await raid_publisher.refresh_public_message(event_id, retry_log_level=logging.INFO)
        except Exception:
            logger.exception("raid_notifications: showing raid %s's post as finished failed", event_id)
            return True
        if not landed:
            logger.info("raid_notifications: raid %s's post is not shown as finished yet; trying next tick", event_id)
            return True
        await wow_raid_sweep_repo.set_finished_rendered(db, event_id, now)
    stats.finished_rendered += 1
    return True


async def _close_one(scope: SessionScope, now: datetime, stats: RunStats) -> bool:
    """Record one raid's passed deadline; a close greys the post and DMs the leader, or cancels a short raid."""
    async with scope() as db:
        event = await wow_raid_sweep_repo.lock_deadline_due(db, now)
        if event is None:
            return False
        if await raid_event_service.apply_deadline(db, event, now) != "closed":
            return True  # only stamped: its leader had closed sign-ups already
        event_id = event.id
        guild = await wow_raid_guild_repo.get(db, event.guild_id)
        cancelled = await _cancel_if_short(db, event, guild)
        dm = None
        if cancelled is None:
            dm = await _leader_dm(db, event, guild)
    if cancelled is not None:
        await _announce_short(event_id, cancelled, stats)
        return True
    await raid_publisher.refresh_public_message(event_id)
    if dm is not None:
        async with rest.make_rest_client() as client:
            await raid_publisher.send_dm(client, *dm)
    stats.deadline_closed += 1
    return True


async def _leader_dm(db: AsyncSession, event: WowRaidEvent, guild: WowRaidGuild | None) -> tuple[str, str] | None:
    """(the leader, the DM) for a close at the deadline; None when they've opted out of DMs."""
    if guild is None:
        return None
    recipients = await raid_event_service.dm_recipients(db, guild=guild, user_ids=[leader_id(event)])
    if not recipients:
        return None
    link = raid_publisher.event_link(guild.discord_guild_id, event)
    return recipients[0], raid_deadline_copy.closed_dm(event, link)


async def _start_one(scope: SessionScope, now: datetime, stats: RunStats) -> bool:
    """Grey one started raid's post: every button off, "This raid has started." — unless sign-ups close short."""
    async with scope() as db:
        event = await wow_raid_sweep_repo.lock_start_due(db, now)
        if event is None:
            return False
        cancelled = None
        if event.closed_at is None:  # sign-ups were still open: they close now
            guild = await wow_raid_guild_repo.get(db, event.guild_id)
            cancelled = await _cancel_if_short(db, event, guild)
        await wow_raid_event_repo.set_start_applied(db, event, now)
        event_id = event.id
    if cancelled is not None:
        await _announce_short(event_id, cancelled, stats)
        return True
    await raid_publisher.refresh_public_message(event_id)
    stats.started += 1
    return True


async def _cancel_if_short(db: AsyncSession, event: WowRaidEvent, guild: WowRaidGuild | None) -> list[str] | None:
    """As sign-ups close by themselves: cancel a raid short of its minimum (who to DM); None when it isn't."""
    if guild is None:
        return None
    return await raid_advanced_service.cancel_if_short(db, event, guild)


async def _announce_short(event_id: uuid.UUID, dm_ids: list[str], stats: RunStats) -> None:
    """After the commit: the post, channel line and DMs of a raid its minimum cancelled."""
    await raid_publisher.announce_cancellation(event_id, dm_ids)
    stats.minimum_cancelled += 1


async def _delete_post_one(scope: SessionScope, now: datetime, stats: RunStats) -> bool:
    """Delete one finished raid's post, its delay after the end passed: stamped first, then the DELETE."""
    async with scope() as db:
        event = await wow_raid_advanced_repo.lock_post_delete_due(db, now, default_length=DEFAULT_LENGTH)
        if event is None:
            return False
        channel_id, message_id = event.channel_id, event.message_id
        await wow_raid_advanced_repo.mark_post_deleted(db, event, now)
    if message_id is None:
        return True
    async with rest.make_rest_client() as client:
        deleted = await raid_publisher.delete_message(client, channel_id, message_id)
    if deleted:
        stats.posts_deleted += 1
    return True


async def _record_one(scope: SessionScope, now: datetime, stats: RunStats) -> bool:
    """Freeze one finished raid's sign-ups as its attendance."""
    async with scope() as db:
        event = await wow_raid_sweep_repo.lock_attendance_due(db, now)
        if event is None:
            return False
        await raid_attendance_service.record(db, event, now)
    stats.attendance_recorded += 1
    return True


async def _repeat_one(scope: SessionScope, now: datetime, stats: RunStats, *, posted: set[uuid.UUID]) -> bool:
    """Post one repeat's next raid; *posted* holds the repeats this tick already posted."""
    try:
        async with scope() as db:
            turn = await raid_repeat_publisher.post_next(db, now, skip=posted)
    except raid_repeat_publisher.RepeatFailed as failed:
        if await raid_repeat_publisher.stop_after_failure(scope, failed):
            stats.repeats_stopped += 1
        return True
    except raid_repeat_publisher.RepeatDeferred as deferred:
        logger.warning("raid_notifications: Discord didn't take a repeat's post (%s); trying next tick", deferred)
        return False
    if turn is None:
        return False
    if turn.kind == "posted":
        posted.add(turn.series_id)
        stats.repeats_posted += 1
        assert turn.event_id is not None
        async with rest.make_rest_client() as client:
            await raid_extras.sync(client, turn.event_id)
            await raid_pin.sync(client, turn.event_id)
    return True
