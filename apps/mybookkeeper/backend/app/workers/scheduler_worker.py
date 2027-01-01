"""
Run with: python -m app.workers.scheduler_worker
Polls Gmail and channel iCal feeds for all connected integrations, sends
rent reminders, and — when this deployment is the transparency primary — runs
the platform-wide daily cost sync.

The loop wakes every ``REMINDER_TICK_MINUTES`` (hourly) to send rent reminders
— a reminder promised for "Saturday about 6pm" cannot wait for a daily cycle —
and to hand leases over to successors that have started (in the host's time
zone; see ``lease_handover_service``), so a hand-over lands within an hour of
the host's local midnight rather than whenever the daily cycle happens to run.
The full sync cycle keeps its own cadence, ``gmail_poll_interval_minutes``
(default 1440, i.e. once a day), and runs on whichever tick it falls due. The channel-iCal poll runs on every cycle — the
operator's per-channel feeds are tiny and the upstream channels poll us
on their own cadence regardless, so over-polling MBK side has no
amplification cost. PR 1.4 keeps it simple by piggy-backing on the
existing scheduler loop; a dedicated 15-minute timer can be split out
in a follow-up if cycle drift becomes an issue.

The transparency cost sync lives here, not in the API lifespan, because it
must run in exactly one process: the API runs one process per uvicorn worker,
while this container is a single replica. It runs on the first tick (startup
catch-up, so a fresh deploy fills the shared object) and then on the first
tick after each daily 00:15 UTC slot — i.e. within one tick of the slot. A
failed run is logged (to Sentry, via ``init_sentry``) and retried on the next
tick until one succeeds; it never stops the loop or delays the rent reminders.

Gmail sync runs as its own background task, started on each full cycle
and owned by the tick loop, not inside the tick. A sync can take hours: it
waits out Anthropic rate limits and the retries of emails whose read failed
(``email_extraction_service.drain_claude_extraction``), and none of that may
delay a rent reminder or a lease hand-over. A full cycle that finds the
previous Gmail sync still running starts no second one; Gmail is then tried
again on each tick (channels and utility plans keep their own cadence) until
a sync starts. A slow sync is only logged at info; one that has run past a
whole full interval looks stuck and is logged as an error, once per sync. A sync still running
``GMAIL_SYNC_HARD_CAP_FULL_INTERVALS`` full intervals after it started is
taken as hung: it is cancelled and a new one started, so a hung sync can't
block every later one. A sync task that dies is logged by its done callback.
Savings research runs the same way, as its own task started on each tick
(``savings_research_task``); it researches only for people who are due.

Every part of a tick is isolated: each org's Gmail sync, the channel-iCal
poll, lease auto-end, the utility-plan check, the rent reminders and the cost
sync each log their own failure and never stop the parts after them — and a
tick that still raises is logged and the loop carries on. Nothing here exits
the worker on a job failure: a restart would re-run the full Gmail sync and
the cost sync (both run on the first tick), so the loop survives instead.
Ticks start every ``REMINDER_TICK_MINUTES`` measured from the previous
tick's start, so a slow tick doesn't push every later one back.

Liveness: the container healthcheck (a shell age test declared in
``app.yaml``) reads a heartbeat file that a background task touches for as long as the
process and its event loop are alive. It says nothing about whether jobs are
succeeding (their failures go to the logs / Sentry); it goes stale only when
the worker has died or something is blocking its event loop. That is why
document parsing and the transparency object's MinIO round trip run in
threads, and why the MinIO client's timeouts are bounded (a MinIO call made
directly on the loop can block it for at most a few minutes). The first
heartbeat is written right after Sentry init and the boot guard pass, so the
deploy's healthcheck wait fails if the worker crash-loops at boot.

SIGTERM / SIGINT end the loop once the current tick (if any) finishes. The
compose ``stop_grace_period`` (app.yaml) gives a reminders-only or cost-sync
tick time to finish. A Gmail sync still running is then cancelled: it hands
the email it was reading back to the queue, due at once and uncounted, and
closes its sync log as interrupted (``email_sync_worker``), so the next full
cycle starts a fresh sync that reads it.
"""
import asyncio
import dataclasses
import datetime as _dt
import logging
import time

from platform_shared.core.boot_guards import check_transparency_sync_configured
from platform_shared.services.transparency.scheduler import (
    is_daily_sync_due,
    run_cost_sync_once,
)
from platform_shared.workers.entrypoint import run_until_signalled, run_worker
from platform_shared.workers.heartbeat import clear_heartbeat
from platform_shared.workers.heartbeat_beater import keep_heartbeat_fresh
from platform_shared.workers.wait_or_stop import wait_or_stop

from app.core.config import settings
from app.core.observability import init_sentry
from app.core.plaid_boot_guard import check_plaid_configured
from app.core.rent_reminder_constants import REMINDER_TICK_MINUTES
from app.core.scheduler_worker_constants import (
    GMAIL_SYNC_CANCEL_GRACE_SECONDS,
    GMAIL_SYNC_HARD_CAP_FULL_INTERVALS,
    HEARTBEAT_INTERVAL_SECONDS,
    HEARTBEAT_PATH,
)
from app.core.sms_sender_boot_guard import check_sms_sender_configured
from app.db.session import AsyncSessionLocal, engine
from app.models.integrations.gmail_sync_run import GmailSyncRun
from app.models.integrations.gmail_sync_target import GmailSyncTarget
from app.repositories import integration_repo
from app.services.leases import lease_handover_service, receipt_auto_send_service
from app.services.net_worth import net_worth_service
from app.services.plaid import plaid_sync_service
from app.services.listings.channel_sync_service import poll_all as poll_all_channels
from app.services.properties import utility_plan_service
from app.services.rent import rent_reminder_dispatch_service
from app.workers.email_sync_worker import sync_gmail_connection
from app.workers.savings_research_task import start_savings_research, stop_savings_research

logger = logging.getLogger(__name__)


def _now() -> _dt.datetime:
    return _dt.datetime.now(_dt.timezone.utc)


async def get_gmail_sync_targets() -> list[GmailSyncTarget]:
    """Gmail connections whose token is still active (not in needs_reauth state)."""
    async with AsyncSessionLocal() as db:
        return await integration_repo.list_active_gmail_sync_targets(db)


async def sync_all_channel_calendars() -> None:
    """Poll every channel_listing with a non-NULL ical_import_url.

    Errors on individual feeds are logged + recorded on the row by
    ``channel_sync_service.poll_one``; this wrapper only catches the
    catastrophic case where ``poll_all`` itself blows up (DB outage,
    etc.) — we log and move on, never crashing the scheduler.
    """
    try:
        polled = await poll_all_channels()
        if polled:
            logger.info("Polled %d channel iCal feeds", polled)
    except Exception:
        logger.exception("Channel iCal sync cycle failed")


async def auto_end_replaced_leases() -> int:
    """End leases whose successor has started in the host's time zone.

    Returns how many were ended; a failure is logged, never raised.
    """
    try:
        return await lease_handover_service.end_replaced_leases(now=_now())
    except Exception:  # noqa: BLE001 — must not skip the rest of the tick
        logger.exception("auto_end_replaced_leases cycle failed")
        return 0


async def flag_expiring_utility_plans() -> int:
    """Log every current utility plan whose fixed term has lapsed or is about to.

    Read-only — it changes no rows. The dashboard card is the operator-facing
    surface; this exists so the same condition is visible server-side (journald
    / Sentry) without anyone having to open the app, which is precisely the
    failure mode a silently-lapsed rate plan exploits.

    Returns the number of plans flagged. Never raises: a failure here must not
    stop the steps after it in the same tick.
    """
    try:
        flagged = await utility_plan_service.sweep_plans_needing_renewal(
            today=_dt.datetime.now(_dt.timezone.utc).date(),
        )
    except Exception:
        logger.exception("flag_expiring_utility_plans cycle failed")
        return 0

    for plan in flagged:
        logger.warning(
            "Utility plan needs renewal: property=%s provider=%s service=%s "
            "term_end=%s days_remaining=%s status=%s",
            plan.property_name,
            plan.provider_name,
            plan.service_type,
            plan.term_end_date,
            plan.days_until_term_end,
            plan.renewal_status,
        )
    return len(flagged)


async def sync_all_gmail() -> None:
    """Sync every connected org's Gmail; one org's failure never skips the rest."""
    try:
        targets = await get_gmail_sync_targets()
    except Exception:  # noqa: BLE001 — the rest of the cycle must still run
        logger.exception("Listing Gmail sync targets failed — skipping Gmail this cycle")
        return
    for target in targets:
        logger.info("Running Gmail sync for org %s", target.organization_id)
        try:
            await sync_gmail_connection(target)
        except Exception:  # noqa: BLE001 — one org's mailbox must not block the others
            logger.exception("Gmail sync failed for org %s", target.organization_id)


async def start_gmail_sync(
    running: GmailSyncRun | None, *, now: float, overrun_seconds: float, cap_seconds: float,
) -> tuple[GmailSyncRun, bool]:
    """Start a Gmail sync in the background. Returns the sync now running and whether this call started it.

    A previous sync still running is left be until it is ``cap_seconds`` old
    (``now`` is ``time.monotonic()``); then it is taken as hung, cancelled,
    and a new one started. While it is left be it is logged at info, since a
    sync can rightly take hours, and as an error once, when it first passes
    ``overrun_seconds`` (a whole full interval).
    """
    if running is not None and not running.task.done():
        age = now - running.started_at
        if age < cap_seconds:
            if age < overrun_seconds or running.overrun_reported:
                logger.info(
                    "The Gmail sync started %.1f hours ago is still running; not starting another, "
                    "trying again next tick",
                    age / 3600,
                )
                return running, False
            logger.error(
                "The Gmail sync started %.1f hours ago is still running, past a whole %.1f-hour cycle; "
                "it is cancelled and replaced at %.1f hours",
                age / 3600, overrun_seconds / 3600, cap_seconds / 3600,
            )
            return dataclasses.replace(running, overrun_reported=True), False
        logger.error(
            "The Gmail sync started %.1f hours ago is past the %.1f-hour cap; cancelling it and starting a new one",
            age / 3600, cap_seconds / 3600,
        )
        await _cancel_gmail_sync(running)
    task = asyncio.create_task(sync_all_gmail(), name="gmail-sync")
    task.add_done_callback(_log_gmail_sync_crash)
    return GmailSyncRun(task=task, started_at=now), True


def _log_gmail_sync_crash(task: asyncio.Task[None]) -> None:
    """Done callback: a sync task that died (not cancelled) is logged, never lost silently."""
    if task.cancelled():
        return
    exc = task.exception()
    if exc is not None:
        logger.error("The Gmail sync task died", exc_info=exc)


async def _cancel_gmail_sync(running: GmailSyncRun) -> None:
    """Cancel a sync and give it GMAIL_SYNC_CANCEL_GRACE_SECONDS to hand its email back and close its log."""
    running.task.cancel()
    done, _ = await asyncio.wait({running.task}, timeout=GMAIL_SYNC_CANCEL_GRACE_SECONDS)
    if not done:
        logger.error("The cancelled Gmail sync didn't stop within %ds", GMAIL_SYNC_CANCEL_GRACE_SECONDS)


async def stop_gmail_sync(running: GmailSyncRun | None) -> None:
    """Cancel a Gmail sync still running at shutdown and wait for it to unwind."""
    if running is None or running.task.done():
        return
    await _cancel_gmail_sync(running)
    logger.info("Cancelled the running Gmail sync at shutdown")


async def sync_plaid_items() -> int:
    """The daily bank sync: pull every connected bank that isn't waiting on
    its owner to sign in again. Returns how many were attempted.

    Never raises: each connection contains its own failure, and a failure to
    even list them must not stop the steps after it in the same tick.
    """
    try:
        return await plaid_sync_service.sync_all_active()
    except Exception:  # noqa: BLE001 — must not skip the steps after it
        logger.exception("Daily Plaid sync failed")
        return 0


async def record_net_worth_snapshots() -> int:
    """Today's net worth snapshot for everyone with something to count, after
    the bank sync so it holds the balances that sync just brought in. Returns
    how many people were recorded.

    Never raises: a failure to even list them must not stop the steps after it.
    """
    try:
        return await net_worth_service.record_all_today(today=_dt.date.today())
    except Exception:  # noqa: BLE001 — must not skip the steps after it
        logger.exception("Daily net worth snapshot failed")
        return 0


async def run_sync_cycle() -> None:
    """Run the in-tick part of a full sync cycle (Gmail runs as its own task).

    Never raises: each step logs and contains its own failure, so one
    failing step never skips the steps after it.
    """
    await sync_all_channel_calendars()
    await flag_expiring_utility_plans()
    await sync_plaid_items()
    await record_net_worth_snapshots()


async def send_due_rent_reminders() -> None:
    """Run the rent-reminder tick; a failure is logged, never raised."""
    try:
        await rent_reminder_dispatch_service.run_tick()
    except Exception:  # noqa: BLE001 — must not skip the cost sync
        logger.exception("Rent reminder tick failed")


async def send_waiting_receipts() -> int:
    """Retry the rent receipts automatic sending owes (blocked ones, Gmail back up). Returns how many were tried.

    Never raises: a failure here must not skip the steps after it in the same tick.
    """
    try:
        return await receipt_auto_send_service.send_waiting_receipts()
    except Exception:  # noqa: BLE001 — must not skip the cost sync
        logger.exception("Automatic receipt sweep failed")
        return 0


async def run_tick(*, full_cycle: bool, transparency_sync: bool) -> bool:
    """One wake-up: lease hand-overs, rent reminders and automatic receipts always, the full sync
    (apart from Gmail, see ``start_gmail_sync``) and the transparency cost
    sync when each is due. Returns whether the cost
    sync ran and succeeded.

    The cost sync goes last so a slow Anthropic call never delays the
    reminders. Every part contains its own failure, so none skips another.
    """
    if full_cycle:
        await run_sync_cycle()
    await auto_end_replaced_leases()
    await send_due_rent_reminders()
    await send_waiting_receipts()
    if not transparency_sync:
        return False
    return await run_cost_sync_once(settings)


async def tick_until_stopped(
    stop: asyncio.Event, *, full_interval_seconds: int, tick_seconds: int, gmail_sync_cap_seconds: float,
) -> None:
    """Tick now and then every ``tick_seconds`` (start to start) until ``stop`` is set.

    A tick that raises is logged and the loop carries on — the worker is
    never exited over a job failure (see the module docstring). Each full
    cycle starts the Gmail sync as a task beside the ticks, retried on each
    tick until one starts (see ``start_gmail_sync``); one still running when
    ``stop`` is set is cancelled.
    """
    last_full: float | None = None
    last_transparency_sync: _dt.datetime | None = None
    gmail_sync: GmailSyncRun | None = None
    savings_research: asyncio.Task[None] | None = None
    gmail_due = False
    try:
        while not stop.is_set():
            started = time.monotonic()
            full_cycle = last_full is None or started - last_full >= full_interval_seconds
            if full_cycle:
                last_full = started
                gmail_due = True
            if gmail_due:
                gmail_sync, gmail_started = await start_gmail_sync(
                    gmail_sync, now=started, overrun_seconds=full_interval_seconds,
                    cap_seconds=gmail_sync_cap_seconds,
                )
                gmail_due = not gmail_started
            savings_research = start_savings_research(savings_research)
            now = _now()
            transparency_sync = settings.transparency_primary and is_daily_sync_due(
                last_run=last_transparency_sync, now=now,
            )
            try:
                synced = await run_tick(full_cycle=full_cycle, transparency_sync=transparency_sync)
            except Exception:  # noqa: BLE001 — the scheduler must outlive any one tick
                logger.exception("Scheduler tick failed")
            else:
                # Only a successful sync counts: a failed one is retried next tick.
                if synced:
                    last_transparency_sync = now
            elapsed = time.monotonic() - started
            await wait_or_stop(stop, max(0.0, tick_seconds - elapsed))
    finally:
        await stop_gmail_sync(gmail_sync)
        await stop_savings_research(savings_research)


async def run_scheduler(stop: asyncio.Event) -> None:
    """Boot (fail loud), then tick with a fresh heartbeat until ``stop`` is set."""
    clear_heartbeat(HEARTBEAT_PATH)
    init_sentry()
    check_transparency_sync_configured(
        transparency_primary=settings.transparency_primary,
        minio_endpoint=settings.minio_endpoint,
        minio_access_key=settings.minio_access_key,
        minio_secret_key=settings.minio_secret_key,
        transparency_shared_bucket=settings.transparency_shared_bucket,
        environment=settings.environment,
    )
    check_plaid_configured(
        environment=settings.environment,
        plaid_client_id=settings.plaid_client_id,
        plaid_secret=settings.plaid_secret,
        frontend_url=settings.frontend_url,
    )
    check_sms_sender_configured(
        sms_backend=settings.sms_backend,
        sms_sender_user_id=settings.sms_sender_user_id,
    )
    full_interval = settings.gmail_poll_interval_minutes * 60
    tick = min(REMINDER_TICK_MINUTES * 60, full_interval)
    logger.info(
        "Scheduler started — full sync every %d minutes, reminders every %d minutes",
        settings.gmail_poll_interval_minutes, tick // 60,
    )
    try:
        async with keep_heartbeat_fresh(HEARTBEAT_PATH, interval_seconds=HEARTBEAT_INTERVAL_SECONDS):
            await tick_until_stopped(
                stop,
                full_interval_seconds=full_interval,
                tick_seconds=tick,
                gmail_sync_cap_seconds=GMAIL_SYNC_HARD_CAP_FULL_INTERVALS * full_interval,
            )
    finally:
        await engine.dispose()
        logger.info("Scheduler stopped")


async def main() -> None:
    await run_until_signalled(run_scheduler)


def run() -> None:
    run_worker(main)


if __name__ == "__main__":
    run()
