"""Keep an error a phone or website reported: check the app-wide caps, scrub it, store it, prune old ones.

Signed-out reports are a ring buffer of ``CLIENT_ERROR_SIGNED_OUT_ROW_CEILING``
rows: at the ceiling the oldest make room, so the newest are kept and the
ceiling never switches signed-out reporting off (the signed-out hourly cap
still can, for the rest of its hour). A full hourly cap is remembered by the
worker (``ClientErrorLimits``) until it has room again; the ceiling never is.
"""
from __future__ import annotations

import logging
import uuid
from collections.abc import Awaitable, Callable
from contextlib import AbstractAsyncContextManager
from datetime import datetime, timedelta, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.aware_datetime import require_aware_utc
from platform_shared.core.client_error_cap import ClientErrorCap
from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_APP_VERSION_MAX_LENGTH,
    CLIENT_ERROR_CODE_MAX_LENGTH,
    CLIENT_ERROR_LOGGER_NAME,
    CLIENT_ERROR_MESSAGE_MAX_LENGTH,
    CLIENT_ERROR_PRUNE_BATCH_SIZE,
    CLIENT_ERROR_RATE_WINDOW_SECONDS,
    CLIENT_ERROR_RETENTION_DAYS,
    CLIENT_ERROR_SCREEN_MAX_LENGTH,
    CLIENT_ERROR_SIGNED_IN_MAX_PER_HOUR,
    CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR,
    CLIENT_ERROR_SIGNED_OUT_ROW_CEILING,
    CLIENT_ERROR_STACK_MAX_LENGTH,
    CLIENT_ERROR_STARTUP_PRUNE_MAX_BATCHES,
    CLIENT_ERROR_TAG_VALUE_MAX_LENGTH,
)
from platform_shared.core.client_error_limits import ClientErrorLimits
from platform_shared.core.fit_utf8_text import fit_utf8_text
from platform_shared.core.scrub_client_error_text import scrub_client_error_text
from platform_shared.db.models.client_error_report import ClientErrorReportMixin
from platform_shared.mappers.client_error_report_mapper import to_client_error_report_row
from platform_shared.repositories import client_error_report_repo
from platform_shared.schemas.client_error.client_error_report_create import ClientErrorReportCreate

UnitOfWorkFactory = Callable[[], AbstractAsyncContextManager[AsyncSession]]

# One line per stored report, ids only: Sentry ignores this logger (observability.init_sentry).
report_logger = logging.getLogger(CLIENT_ERROR_LOGGER_NAME)
# Problems with reporting itself, such as a cap tripping. These do reach Sentry, at most once an hour per cap per worker.
logger = logging.getLogger(__name__)

_NO_MESSAGE = "(no message)"


def _fit(text: str | None, max_bytes: int) -> str | None:
    return None if text is None else fit_utf8_text(scrub_client_error_text(text), max_bytes) or None


def prepare_report(report: ClientErrorReportCreate) -> ClientErrorReportCreate:
    """The report as it is stored: every text field scrubbed, then cut to its cap in UTF-8 bytes.

    Scrubbing can make a field longer ("a@b.co" becomes "***@b.co"), so the cut
    comes after it, and keeps every field within its column.
    """
    tags = {key: _fit(value, CLIENT_ERROR_TAG_VALUE_MAX_LENGTH) for key, value in report.tags.items()}
    return report.model_copy(
        update={
            "message": _fit(report.message, CLIENT_ERROR_MESSAGE_MAX_LENGTH) or _NO_MESSAGE,
            "stack": _fit(report.stack, CLIENT_ERROR_STACK_MAX_LENGTH),
            "screen": _fit(report.screen, CLIENT_ERROR_SCREEN_MAX_LENGTH),
            "error_code": _fit(report.error_code, CLIENT_ERROR_CODE_MAX_LENGTH),
            "app_version": _fit(report.app_version, CLIENT_ERROR_APP_VERSION_MAX_LENGTH),
            "tags": {key: value for key, value in tags.items() if value},
        }
    )


def _hourly_cap(*, signed_in: bool) -> tuple[ClientErrorCap, int]:
    """The hourly cap a report counts against, and how many reports it allows."""
    if signed_in:
        return ClientErrorCap.SIGNED_IN_HOURLY, CLIENT_ERROR_SIGNED_IN_MAX_PER_HOUR
    return ClientErrorCap.SIGNED_OUT_HOURLY, CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR


async def _hourly_cap_full_until(
    db: AsyncSession, report_model: type[ClientErrorReportMixin], *, signed_in: bool, max_per_hour: int, now: datetime,
) -> datetime | None:
    """Through when the cap stays full, or None while it has room.

    It is full while ``max_per_hour`` reports are under an hour old, so until
    the ``max_per_hour``-th newest of them is an hour old. Reports stored
    meanwhile can only keep it full longer, and the table is asked again then.
    Reports deleted sooner (a deleted account's) can open it earlier than this.
    """
    window = timedelta(seconds=CLIENT_ERROR_RATE_WINDOW_SECONDS)
    filled_at = await client_error_report_repo.nth_newest_created_since(
        db, report_model, now - window, signed_in=signed_in, n=max_per_hour,
    )
    return None if filled_at is None else require_aware_utc(filled_at, name="created_at") + window


async def _make_room_for_signed_out(
    db: AsyncSession, report_model: type[ClientErrorReportMixin], limits: ClientErrorLimits,
) -> None:
    """At the signed-out ceiling, delete the oldest signed-out reports so one more fits: a ring buffer.

    Reports stored at the same moment can each pass the count before any commits,
    overshooting by up to one row per concurrent request (see the ceiling's
    constant); counting a batch past the ceiling lets the next report take that
    back. Signed-in reports are never touched.
    """
    ceiling = CLIENT_ERROR_SIGNED_OUT_ROW_CEILING
    stored = await client_error_report_repo.count_signed_out_up_to(
        db, report_model, ceiling + CLIENT_ERROR_PRUNE_BATCH_SIZE,
    )
    if stored < ceiling:
        return
    await client_error_report_repo.delete_oldest_signed_out(
        db, report_model, min(stored - ceiling + 1, CLIENT_ERROR_PRUNE_BATCH_SIZE),
    )
    if limits.first_time_this_window(ClientErrorCap.SIGNED_OUT_ROWS):
        logger.warning(
            "Client error reports: the %s cap (%d) is reached, so the oldest signed-out reports are deleted to make room",
            ClientErrorCap.SIGNED_OUT_ROWS.value,
            ceiling,
        )


async def record_client_error(
    *,
    unit_of_work_factory: UnitOfWorkFactory,
    report_model: type[ClientErrorReportMixin],
    report: ClientErrorReportCreate,
    user_id: uuid.UUID | None,
    limits: ClientErrorLimits,
    charge_sender: Callable[[], None],
    now: datetime | None = None,
) -> uuid.UUID | None:
    """Store one report and prune a batch of expired ones, in one transaction.

    Returns the new report's id, or None when an hourly cap refused it. The
    caps are counted in the table, so they hold across workers and restarts.
    Once the table says a cap is full, ``limits`` remembers until when, and
    reports refused before then touch no database connection: a refused
    report spends no sender's limit, so nothing else stops one sender from
    sending them without end. ``charge_sender`` runs only once the caps have
    passed; when it raises (the sender is over their limit), nothing is
    written. A signed-out report at the signed-out ceiling is still stored:
    the oldest signed-out reports make room for it.
    """
    moment = now or datetime.now(timezone.utc)
    signed_in = user_id is not None
    cap, max_per_hour = _hourly_cap(signed_in=signed_in)
    if limits.cap_is_full(cap, moment):
        return None
    prepared = prepare_report(report)
    async with unit_of_work_factory() as db:
        full_until = await _hourly_cap_full_until(
            db, report_model, signed_in=signed_in, max_per_hour=max_per_hour, now=moment,
        )
        if full_until is not None:
            limits.remember_full_cap(cap, full_until)
            if limits.first_time_this_window(cap):
                logger.warning("Client error reports refused: the %s cap is reached", cap.value)
            return None
        charge_sender()
        if not signed_in:
            await _make_room_for_signed_out(db, report_model, limits)
        row = to_client_error_report_row(report_model, prepared, user_id=user_id)
        # Read before the commit, which expires the row's attributes.
        report_id = row.id
        client_error_report_repo.add(db, row)
        await _prune_batch(db, report_model, moment)
    report_logger.info(
        "Client error report id=%s user_id=%s platform=%s kind=%s error_code=%s",
        report_id,
        user_id,
        prepared.platform.value,
        prepared.kind.value,
        prepared.error_code,
    )
    return report_id


async def _prune_batch(db: AsyncSession, report_model: type[ClientErrorReportMixin], now: datetime) -> int:
    cutoff = now - timedelta(days=CLIENT_ERROR_RETENTION_DAYS)
    return await client_error_report_repo.delete_batch_created_before(
        db, report_model, cutoff, CLIENT_ERROR_PRUNE_BATCH_SIZE,
    )


async def prune_expired_client_errors(
    *,
    unit_of_work_factory: UnitOfWorkFactory,
    report_model: type[ClientErrorReportMixin],
    now: datetime | None = None,
    max_batches: int = CLIENT_ERROR_STARTUP_PRUNE_MAX_BATCHES,
) -> int:
    """Delete expired reports a batch per transaction, up to ``max_batches``. Returns how many went.

    For startup: a table that took no reports for a while (nothing prunes it
    then) is brought back to the retention window without one long delete.
    """
    moment = now or datetime.now(timezone.utc)
    deleted = 0
    for _ in range(max_batches):
        async with unit_of_work_factory() as db:
            batch = await _prune_batch(db, report_model, moment)
        deleted += batch
        if batch < CLIENT_ERROR_PRUNE_BATCH_SIZE:
            break
    return deleted


def build_client_error_prune_hook(
    *, unit_of_work_factory: UnitOfWorkFactory, report_model: type[ClientErrorReportMixin],
) -> Callable[[], Awaitable[None]]:
    """The ``prune_client_errors`` hook for ``create_app_lifespan``."""

    async def prune() -> None:
        deleted = await prune_expired_client_errors(
            unit_of_work_factory=unit_of_work_factory, report_model=report_model,
        )
        if deleted:
            logger.info("Deleted %d expired client error reports at startup", deleted)

    return prune
