"""A receipt automatic sending can't send is retried with growing delays, then left for the host.

Every send that claims a receipt takes a receipt number, so a receipt Gmail keeps rejecting
must not be retried each sweep for a month. Blockers that stop a send before the claim cost
nothing, and the host's own send is never limited.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.receipt_auto_send_constants import (
    AUTO_SEND_MAX_ATTEMPTS,
    AUTO_SEND_RETRY_DELAYS,
    AUTO_SEND_SWEEP_SLACK,
)
from app.db import post_commit
from app.models.integrations.integration import Integration
from app.models.leases.pending_rent_receipt import PendingRentReceipt
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.schemas.leases.auto_send_candidate import AutoSendCandidate
from app.services.email import gmail_attachment_send_service
from app.services.email.constants import GMAIL_SEND_CLAIM_STALE_AFTER
from app.services.email.exceptions import GmailSendError
from app.services.leases import receipt_auto_send_service, receipt_send_service, receipt_service
from tests.receipt_seed import CLIENT_TODAY, PERIOD_END, PERIOD_START
from tests.receipt_seed import seed_receipt as _seed

pytestmark = pytest.mark.usefixtures("receipt_sessions", "receipt_storage")


@pytest.fixture
def ids(test_org: Organization, test_user: User) -> tuple[Organization, User]:
    return test_org, test_user


def _hours_ago(hours: int) -> _dt.datetime:
    return _dt.datetime.now(_dt.timezone.utc) - _dt.timedelta(hours=hours)


async def _row(db: AsyncSession, txn_id: uuid.UUID) -> PendingRentReceipt:
    return (await db.execute(
        select(PendingRentReceipt)
        .where(PendingRentReceipt.transaction_id == txn_id)
        .execution_options(populate_existing=True)
    )).scalar_one()


async def _queue_and_attempt(
    db: AsyncSession, org: Organization, user: User, *, gmail_needs_reauth: bool = False, **seed: object,
) -> uuid.UUID:
    """Queue a receipt with automatic sending on; the send right after the commit is attempt one."""
    txn_id = await _seed(db, org=org, user=user, queue_receipt=False, **seed)
    if gmail_needs_reauth:
        await db.execute(update(Integration).where(Integration.organization_id == org.id).values(needs_reauth=True))
    await db.execute(
        update(Organization).where(Organization.id == org.id).values(receipt_auto_send_since=_hours_ago(1))
    )
    await db.commit()
    applicant_id = (await db.execute(
        select(Transaction.applicant_id).where(Transaction.id == txn_id)
    )).scalar_one()
    await receipt_service.create_pending_receipt_in_session(
        db, transaction_id=txn_id, applicant_id=applicant_id, user_id=user.id, organization_id=org.id,
    )
    await db.commit()
    await post_commit.wait_for_actions()
    return txn_id


async def _wait_out(db: AsyncSession, txn_id: uuid.UUID, delay: _dt.timedelta, *, extra: _dt.timedelta) -> None:
    """Move the last attempt back so ``delay`` plus ``extra`` has passed since it."""
    await db.execute(
        update(PendingRentReceipt)
        .where(PendingRentReceipt.transaction_id == txn_id)
        .values(last_auto_send_attempt_at=_dt.datetime.now(_dt.timezone.utc) - delay - extra)
    )
    await db.commit()


@pytest.mark.asyncio
async def test_each_failed_attempt_waits_longer_before_the_next(db: AsyncSession, ids, receipt_gmail_send) -> None:
    org, user = ids
    receipt_gmail_send.side_effect = GmailSendError("Gmail said no")
    txn_id = await _queue_and_attempt(db, org, user)
    assert (await _row(db, txn_id)).auto_send_attempts == 1

    for attempts_so_far, delay in enumerate(AUTO_SEND_RETRY_DELAYS, start=1):
        await _wait_out(db, txn_id, delay, extra=-AUTO_SEND_SWEEP_SLACK - _dt.timedelta(minutes=1))  # too soon
        assert await receipt_auto_send_service.send_waiting_receipts() == 0
        assert (await _row(db, txn_id)).auto_send_attempts == attempts_so_far

        # The attempt is stamped a little after its sweep began, so the next sweep, up to the slack early, is due.
        await _wait_out(db, txn_id, delay, extra=-AUTO_SEND_SWEEP_SLACK / 2)
        assert await receipt_auto_send_service.send_waiting_receipts() == 1
        assert (await _row(db, txn_id)).auto_send_attempts == attempts_so_far + 1

    assert receipt_gmail_send.await_count == AUTO_SEND_MAX_ATTEMPTS


@pytest.mark.asyncio
async def test_after_the_cap_it_stops_and_the_queue_says_so(db: AsyncSession, ids, receipt_gmail_send) -> None:
    org, user = ids
    receipt_gmail_send.side_effect = GmailSendError("Gmail said no")
    txn_id = await _queue_and_attempt(db, org, user)
    for delay in AUTO_SEND_RETRY_DELAYS:
        await _wait_out(db, txn_id, delay, extra=_dt.timedelta(minutes=1))
        await receipt_auto_send_service.send_waiting_receipts()
    assert (await _row(db, txn_id)).auto_send_attempts == AUTO_SEND_MAX_ATTEMPTS
    sends = receipt_gmail_send.await_count

    await _wait_out(db, txn_id, _dt.timedelta(days=20), extra=_dt.timedelta(0))
    assert await receipt_auto_send_service.send_waiting_receipts() == 0
    await receipt_auto_send_service.send_queued_receipt(transaction_id=txn_id, organization_id=org.id)

    assert receipt_gmail_send.await_count == sends
    row = await _row(db, txn_id)
    assert row.status == "pending"  # still queued for the host
    listed = await receipt_service.get_pending_receipt_list(organization_id=org.id, user_id=user.id)
    assert [item.auto_send_gave_up for item in listed.items] == [True]
    assert listed.items[0].send_blocker is None  # the host can still send it


@pytest.mark.asyncio
async def test_a_receipt_still_inside_its_attempts_is_not_marked_gave_up(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    receipt_gmail_send.side_effect = GmailSendError("Gmail said no")
    await _queue_and_attempt(db, org, user)

    listed = await receipt_service.get_pending_receipt_list(organization_id=org.id, user_id=user.id)

    assert [item.auto_send_gave_up for item in listed.items] == [False]


@pytest.mark.asyncio
async def test_the_host_can_still_send_after_automatic_sending_gave_up(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    receipt_gmail_send.side_effect = GmailSendError("Gmail said no")
    txn_id = await _queue_and_attempt(db, org, user)
    for delay in AUTO_SEND_RETRY_DELAYS:
        await _wait_out(db, txn_id, delay, extra=_dt.timedelta(minutes=1))
        await receipt_auto_send_service.send_waiting_receipts()
    receipt_gmail_send.side_effect = None
    receipt_gmail_send.return_value = "gmail-sent-1"

    await receipt_send_service.send_receipt(
        transaction_id=txn_id, organization_id=org.id, user_id=user.id,
        period_start=PERIOD_START, period_end=PERIOD_END, payment_method=None, today=CLIENT_TODAY,
    )

    row = await _row(db, txn_id)
    assert row.status == "sent"
    assert row.auto_send_attempts == AUTO_SEND_MAX_ATTEMPTS  # the host's send isn't an automatic attempt


@pytest.mark.asyncio
async def test_a_failed_manual_send_does_not_use_up_automatic_attempts(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user)
    receipt_gmail_send.side_effect = GmailSendError("Gmail said no")

    with pytest.raises(Exception, match="Gmail said no"):
        await receipt_send_service.send_receipt(
            transaction_id=txn_id, organization_id=org.id, user_id=user.id,
            period_start=PERIOD_START, period_end=PERIOD_END, payment_method=None, today=CLIENT_TODAY,
        )

    row = await _row(db, txn_id)
    assert row.auto_send_attempts == 0
    assert row.last_auto_send_attempt_at is None


@pytest.mark.asyncio
async def test_a_tenant_with_no_email_is_never_counted_as_an_attempt(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _queue_and_attempt(db, org, user, tenant_email=None)

    for _ in range(AUTO_SEND_MAX_ATTEMPTS + 2):
        assert await receipt_auto_send_service.send_waiting_receipts() == 1

    receipt_gmail_send.assert_not_awaited()
    row = await _row(db, txn_id)
    assert row.auto_send_attempts == 0
    assert row.last_auto_send_attempt_at is None


@pytest.mark.asyncio
async def test_a_disconnected_gmail_is_never_counted_and_sending_resumes_on_reconnect(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _queue_and_attempt(db, org, user, gmail_needs_reauth=True)
    for _ in range(AUTO_SEND_MAX_ATTEMPTS + 2):
        await receipt_auto_send_service.send_waiting_receipts()
    assert (await _row(db, txn_id)).auto_send_attempts == 0

    await db.execute(update(Integration).where(Integration.organization_id == org.id).values(needs_reauth=False))
    await db.commit()
    assert await receipt_auto_send_service.send_waiting_receipts() == 1

    row = await _row(db, txn_id)
    assert row.status == "sent"
    assert row.auto_send_attempts == 1


@pytest.mark.asyncio
async def test_a_sweep_working_from_an_old_list_cannot_claim_past_the_backoff(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    receipt_gmail_send.side_effect = GmailSendError("Gmail said no")
    txn_id = await _queue_and_attempt(db, org, user)  # attempt one just failed and was released
    row = await _row(db, txn_id)
    stale_candidate = AutoSendCandidate(
        transaction_id=txn_id, organization_id=org.id, user_id=user.id, applicant_id=row.applicant_id,
        period_start_date=row.period_start_date, period_end_date=row.period_end_date,
    )

    await receipt_auto_send_service._attempt(stale_candidate)

    assert receipt_gmail_send.await_count == 1
    assert (await _row(db, txn_id)).auto_send_attempts == 1


@pytest.mark.asyncio
async def test_a_send_left_unconfirmed_on_the_last_attempt_is_still_settled_against_gmail(
    db: AsyncSession, ids, receipt_gmail_send, monkeypatch: pytest.MonkeyPatch,
) -> None:
    org, user = ids
    receipt_gmail_send.side_effect = GmailSendError("Gmail said no")
    txn_id = await _queue_and_attempt(db, org, user)
    await db.execute(
        update(PendingRentReceipt)
        .where(PendingRentReceipt.transaction_id == txn_id)
        .values(
            status="sending",
            send_message_id="<unknown-outcome@x>",
            sender_gmail_address="host@gmail.com",
            send_claimed_at=_dt.datetime.now(_dt.timezone.utc) - GMAIL_SEND_CLAIM_STALE_AFTER - _dt.timedelta(minutes=1),
            auto_send_attempts=AUTO_SEND_MAX_ATTEMPTS,
            last_auto_send_attempt_at=_dt.datetime.now(_dt.timezone.utc),
        )
    )
    await db.commit()
    listed = await receipt_service.get_pending_receipt_list(organization_id=org.id, user_id=user.id)
    assert [item.auto_send_gave_up for item in listed.items] == [False]  # it may well have gone out
    monkeypatch.setattr(gmail_attachment_send_service, "find_sent_message_id", AsyncMock(return_value="gmail-found"))

    assert await receipt_auto_send_service.send_waiting_receipts() == 1

    assert (await _row(db, txn_id)).status == "sent"
    assert receipt_gmail_send.await_count == 1  # nothing was emailed again
