"""Email rent receipts to tenants without the host pressing Send.

For an organization that turned automatic sending on, a receipt is sent as soon
as the attribution that queued it commits, and the scheduler retries the ones
that couldn't be sent yet. Both go through ``receipt_send_service.send_receipt``,
so every guarantee of a manual send holds: one email per receipt however many
sends race (the claim), and a ``sending`` row whose outcome is unknown is settled
by searching Gmail, never sent again blindly.

A receipt that can't be sent stays ``pending`` in the queue, which already shows
its blocker (no tenant email, no lease, Gmail not ready); the sweep tries again
each tick, so a fixed blocker or a reconnected Gmail gets the email without the
host doing anything. Those blockers stop a send before it claims the receipt, so they
cost nothing. A send that does claim it takes a receipt number, so each such attempt
is counted: the retries back off (``AUTO_SEND_RETRY_DELAYS``) and stop after
``AUTO_SEND_MAX_ATTEMPTS``, leaving the receipt queued flagged for the host, whose own
send is never limited by the count. Only receipts queued after the setting was turned on are
ever sent (see ``receipt_auto_send_settings_service``), and none older than
``AUTO_SEND_MAX_AGE``.

The send runs after the attribution's commit (``run_after_commit``), never in
it: an email failure cannot roll back or block the attribution.
"""
from __future__ import annotations

import datetime as _dt
import logging
import uuid
from functools import partial

from platform_shared.core.audit_actor import audit_actor
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.datetime_utils import as_utc, local_date
from app.core.receipt_auto_send_constants import AUTO_SEND_MAX_AGE, AUTO_SEND_SWEEP_BATCH_SIZE
from app.core.rent_reminder_constants import DEFAULT_REMINDER_TIMEZONE
from app.db.post_commit import run_after_commit
from app.db.session import AsyncSessionLocal
from app.models.leases.pending_rent_receipt import PendingRentReceipt
from app.repositories.leases import pending_rent_receipt_auto_send_repo
from app.repositories.organization import organization_repo
from app.repositories.rent import rent_reminder_plan_repo
from app.schemas.leases.auto_send_candidate import AutoSendCandidate
from app.services.leases import receipt_send_service
from app.services.leases.exceptions import (
    ReceiptAlreadySentError,
    ReceiptDismissedError,
    ReceiptGmailReauthError,
    ReceiptGmailSendError,
    ReceiptMissingApplicantEmailError,
    ReceiptMissingIntegrationError,
    ReceiptMissingLeaseError,
    ReceiptMissingSendScopeError,
    ReceiptSendInProgressError,
    ReceiptSendUnconfirmedError,
    ReceiptSentFromOtherGmailError,
    ReceiptSentNotRecordedError,
    ReceiptTenantOfOtherMemberError,
    ReceiptTransactionNotAttributedError,
)

logger = logging.getLogger(__name__)

# Why a receipt waits in the queue: the queue shows the reason, so these are states, not faults.
_LEFT_QUEUED = (
    ReceiptTransactionNotAttributedError,
    ReceiptTenantOfOtherMemberError,
    ReceiptMissingApplicantEmailError,
    ReceiptMissingLeaseError,
    ReceiptMissingIntegrationError,
    ReceiptMissingSendScopeError,
    ReceiptGmailReauthError,
)
# Already handled, or being handled by another send: nothing to do.
_NOTHING_TO_DO = (ReceiptAlreadySentError, ReceiptDismissedError, ReceiptSendInProgressError)
# A send that went wrong, or whose outcome is unknown: kept for the next sweep to settle or retry.
_SEND_FAILED = (
    ReceiptGmailSendError,
    ReceiptSendUnconfirmedError,
    ReceiptSentNotRecordedError,
    ReceiptSentFromOtherGmailError,
)


def _now() -> _dt.datetime:
    return _dt.datetime.now(_dt.timezone.utc)


async def queue_for_auto_send(db: AsyncSession, receipt: PendingRentReceipt) -> None:
    """Send ``receipt`` once the caller's transaction commits, if its organization has automatic sending on.

    Called with the receipt just queued, in the attribution's session. Does nothing for a
    receipt queued before the setting was switched on (an existing row the attribution
    found again), or one that is no longer waiting.
    """
    since = await organization_repo.get_receipt_auto_send_since(db, receipt.organization_id)
    if since is None or receipt.status != "pending" or as_utc(receipt.created_at) < as_utc(since):
        return
    run_after_commit(
        db,
        partial(
            send_queued_receipt,
            transaction_id=receipt.transaction_id,
            organization_id=receipt.organization_id,
        ),
    )


async def send_queued_receipt(*, transaction_id: uuid.UUID, organization_id: uuid.UUID) -> None:
    """Send one receipt right after its attribution committed. Never raises for a send problem."""
    now = _now()
    async with AsyncSessionLocal() as db:
        candidate = await pending_rent_receipt_auto_send_repo.get_auto_sendable(
            db,
            transaction_id=transaction_id,
            organization_id=organization_id,
            oldest_created_at=now - AUTO_SEND_MAX_AGE,
            now=now,
        )
    if candidate is None:
        return  # switched off, dismissed or sent meanwhile
    await _attempt(candidate)


async def send_waiting_receipts() -> int:
    """The scheduler's sweep: retry every receipt automatic sending owes. Returns how many were attempted.

    A receipt's failure is logged and never stops the rest.
    """
    now = _now()
    async with AsyncSessionLocal() as db:
        candidates = await pending_rent_receipt_auto_send_repo.list_auto_sendable(
            db,
            oldest_created_at=now - AUTO_SEND_MAX_AGE,
            now=now,
            limit=AUTO_SEND_SWEEP_BATCH_SIZE,
        )
    for candidate in candidates:
        await _attempt(candidate)
    return len(candidates)


async def _issue_date(candidate: AutoSendCandidate) -> _dt.date:
    """Today in the host's time zone: the tenant's reminder-plan zone, as lease hand-overs read it."""
    async with AsyncSessionLocal() as db:
        plan = await rent_reminder_plan_repo.get_for_applicant(
            db, organization_id=candidate.organization_id, applicant_id=candidate.applicant_id,
        )
    zone = plan.timezone if plan is not None else DEFAULT_REMINDER_TIMEZONE
    return local_date(_now(), zone)


async def _attempt(candidate: AutoSendCandidate) -> None:
    context = {
        "transaction_id": str(candidate.transaction_id),
        "organization_id": str(candidate.organization_id),
    }
    try:
        today = await _issue_date(candidate)
        with audit_actor(candidate.user_id):
            await receipt_send_service.send_receipt(
                transaction_id=candidate.transaction_id,
                organization_id=candidate.organization_id,
                user_id=candidate.user_id,
                period_start=candidate.period_start_date,
                period_end=candidate.period_end_date,
                payment_method=None,
                today=today,
                automatic=True,
            )
    except _NOTHING_TO_DO as exc:
        logger.info("Automatic receipt send skipped: %s", exc, extra=context)
    except _LEFT_QUEUED as exc:
        logger.info("Receipt left in the queue, not sent automatically: %s", exc, extra=context)
    except _SEND_FAILED as exc:
        logger.warning(
            "Automatic receipt send failed (%s); it stays queued and is retried: %s",
            type(exc).__name__, exc, extra=context,
        )
    except Exception:  # noqa: BLE001 — one receipt must not stop the rest, nor the caller
        logger.exception("Automatic receipt send crashed; it stays queued and is retried", extra=context)
