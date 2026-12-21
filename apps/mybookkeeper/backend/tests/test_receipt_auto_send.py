"""Rent receipts are emailed automatically, once, and only for payments attributed after it was turned on.

The send starts after the attribution commits and never inside it. A receipt that
can't be sent stays queued and the sweep sends it once it can. Racing a manual
send, the tenant still gets one email.
"""
from __future__ import annotations

import asyncio
import datetime as _dt
import uuid
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.receipt_auto_send_constants import AUTO_SEND_MAX_AGE, AUTO_SEND_RETRY_DELAYS
from app.db import post_commit
from app.models.integrations.integration import Integration
from app.models.leases.pending_rent_receipt import PendingRentReceipt
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories.organization import organization_repo
from app.schemas.leases.auto_send_candidate import AutoSendCandidate
from app.services.email import gmail_attachment_send_service
from app.services.email.constants import GMAIL_SEND_CLAIM_STALE_AFTER
from app.services.email.exceptions import GmailSendError, GmailSendOutcomeUnknownError
from app.services.leases import (
    receipt_auto_send_service,
    receipt_auto_send_settings_service,
    receipt_send_service,
    receipt_service,
)
from app.services.leases.exceptions import ReceiptSendInProgressError
from tests.receipt_seed import CLIENT_TODAY, PERIOD_END, PERIOD_START
from tests.receipt_seed import seed_receipt as _seed

pytestmark = pytest.mark.usefixtures("receipt_sessions", "receipt_storage")


@pytest.fixture
def ids(test_org: Organization, test_user: User) -> tuple[Organization, User]:
    return test_org, test_user


def _hours_ago(hours: int) -> _dt.datetime:
    return _dt.datetime.now(_dt.timezone.utc) - _dt.timedelta(hours=hours)


async def _turn_on(db: AsyncSession, org: Organization, *, since: _dt.datetime | None = None) -> None:
    await db.execute(
        update(Organization)
        .where(Organization.id == org.id)
        .values(receipt_auto_send_since=since or _hours_ago(1))
    )
    await db.commit()


async def _row(db: AsyncSession, txn_id: uuid.UUID) -> PendingRentReceipt:
    return (await db.execute(
        select(PendingRentReceipt)
        .where(PendingRentReceipt.transaction_id == txn_id)
        .execution_options(populate_existing=True)
    )).scalar_one()


async def _set_queued_at(db: AsyncSession, txn_id: uuid.UUID, moment: _dt.datetime) -> None:
    await db.execute(
        update(PendingRentReceipt)
        .where(PendingRentReceipt.transaction_id == txn_id)
        .values(created_at=moment)
    )
    await db.commit()


async def _attribute(db: AsyncSession, org: Organization, user: User, txn_id: uuid.UUID, *, commit: bool = True) -> None:
    """Queue the receipt as an attribution does, in the caller's session."""
    applicant_id = (await db.execute(
        select(Transaction.applicant_id).where(Transaction.id == txn_id)
    )).scalar_one()
    await receipt_service.create_pending_receipt_in_session(
        db,
        transaction_id=txn_id,
        applicant_id=applicant_id,
        user_id=user.id,
        organization_id=org.id,
    )
    if commit:
        await db.commit()
    await post_commit.wait_for_actions()


async def _manual_send(org: Organization, user: User, txn_id: uuid.UUID) -> None:
    await receipt_send_service.send_receipt(
        transaction_id=txn_id, organization_id=org.id, user_id=user.id,
        period_start=PERIOD_START, period_end=PERIOD_END, payment_method=None, today=CLIENT_TODAY,
    )


@pytest.mark.asyncio
async def test_setting_on_sends_the_receipt_after_the_attribution_commits(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user, queue_receipt=False)
    await _turn_on(db, org)

    await _attribute(db, org, user, txn_id, commit=False)
    receipt_gmail_send.assert_not_awaited()  # queued in the transaction, not sent from inside it

    await db.commit()
    await post_commit.wait_for_actions()

    assert receipt_gmail_send.await_count == 1
    assert (await _row(db, txn_id)).status == "sent"


@pytest.mark.asyncio
async def test_a_savepoint_ending_inside_the_transaction_neither_sends_nor_forgets_the_send(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user, queue_receipt=False)
    await _turn_on(db, org)

    await _attribute(db, org, user, txn_id, commit=False)
    async with db.begin_nested():  # e.g. a snapshot upsert later in the same unit of work
        pass
    nested = await db.begin_nested()
    await nested.rollback()
    await post_commit.wait_for_actions()
    receipt_gmail_send.assert_not_awaited()  # the attribution has not committed yet

    await db.commit()
    await post_commit.wait_for_actions()

    assert receipt_gmail_send.await_count == 1


@pytest.mark.asyncio
async def test_a_rolled_back_attribution_sends_nothing(db: AsyncSession, ids, receipt_gmail_send) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user, queue_receipt=False)
    await _turn_on(db, org)

    await _attribute(db, org, user, txn_id, commit=False)
    await db.rollback()
    await post_commit.wait_for_actions()

    receipt_gmail_send.assert_not_awaited()


@pytest.mark.asyncio
async def test_setting_off_sends_nothing_and_the_receipt_waits_for_the_host(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user, queue_receipt=False)

    await _attribute(db, org, user, txn_id)
    assert await receipt_auto_send_service.send_waiting_receipts() == 0

    receipt_gmail_send.assert_not_awaited()
    assert (await _row(db, txn_id)).status == "pending"


@pytest.mark.asyncio
async def test_turning_it_off_after_queueing_stops_the_send(db: AsyncSession, ids, receipt_gmail_send) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user)
    await _turn_on(db, org, since=_hours_ago(2))
    await db.execute(update(Organization).where(Organization.id == org.id).values(receipt_auto_send_since=None))
    await db.commit()

    assert await receipt_auto_send_service.send_waiting_receipts() == 0
    await receipt_auto_send_service.send_queued_receipt(transaction_id=txn_id, organization_id=org.id)

    receipt_gmail_send.assert_not_awaited()


@pytest.mark.asyncio
async def test_a_gmail_failure_leaves_the_attribution_committed_and_the_receipt_queued(
    db: AsyncSession, ids, receipt_gmail_send, caplog: pytest.LogCaptureFixture,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user, queue_receipt=False)
    await _turn_on(db, org)
    receipt_gmail_send.side_effect = GmailSendError("Gmail said no")

    with caplog.at_level("WARNING"):
        await _attribute(db, org, user, txn_id)

    row = await _row(db, txn_id)
    assert row.status == "pending"
    assert row.send_message_id is None  # the claim was released: nothing went out
    warning = next(r for r in caplog.records if "Automatic receipt send failed" in r.getMessage())
    assert warning.levelname == "WARNING"
    assert warning.transaction_id == str(txn_id)  # type: ignore[attr-defined]
    assert warning.organization_id == str(org.id)  # type: ignore[attr-defined]


@pytest.mark.asyncio
async def test_a_tenant_with_no_email_stays_queued_until_the_host_adds_one(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user, queue_receipt=False, tenant_email=None)
    await _turn_on(db, org)

    await _attribute(db, org, user, txn_id)
    await receipt_auto_send_service.send_waiting_receipts()

    receipt_gmail_send.assert_not_awaited()
    assert (await _row(db, txn_id)).status == "pending"


@pytest.mark.asyncio
async def test_the_sweep_sends_once_a_disconnected_gmail_is_reconnected(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user, queue_receipt=False)
    await db.execute(update(Integration).where(Integration.organization_id == org.id).values(needs_reauth=True))
    await _turn_on(db, org)

    await _attribute(db, org, user, txn_id)
    receipt_gmail_send.assert_not_awaited()
    assert (await _row(db, txn_id)).status == "pending"

    await db.execute(update(Integration).where(Integration.organization_id == org.id).values(needs_reauth=False))
    await db.commit()
    assert await receipt_auto_send_service.send_waiting_receipts() == 1

    assert receipt_gmail_send.await_count == 1
    assert (await _row(db, txn_id)).status == "sent"
    assert await receipt_auto_send_service.send_waiting_receipts() == 0


@pytest.mark.asyncio
async def test_turning_it_on_never_sends_the_receipts_already_waiting(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    waiting = await _seed(db, org=org, user=user)
    await _set_queued_at(db, waiting, _hours_ago(3))
    await _turn_on(db, org, since=_hours_ago(1))

    assert await receipt_auto_send_service.send_waiting_receipts() == 0
    await receipt_auto_send_service.send_queued_receipt(transaction_id=waiting, organization_id=org.id)

    receipt_gmail_send.assert_not_awaited()
    assert (await _row(db, waiting)).status == "pending"


@pytest.mark.asyncio
async def test_only_the_receipt_queued_after_turning_it_on_is_sent(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    before = await _seed(db, org=org, user=user)
    await _set_queued_at(db, before, _hours_ago(3))
    after = await _seed(db, org=org, user=user, with_integration=False)
    await _set_queued_at(db, after, _hours_ago(1))
    await _turn_on(db, org, since=_hours_ago(2))

    assert await receipt_auto_send_service.send_waiting_receipts() == 1

    assert receipt_gmail_send.await_count == 1
    assert (await _row(db, before)).status == "pending"
    assert (await _row(db, after)).status == "sent"


@pytest.mark.asyncio
async def test_a_receipt_requeued_by_a_second_attribution_is_not_a_new_one(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    waiting = await _seed(db, org=org, user=user)
    await _set_queued_at(db, waiting, _hours_ago(3))
    await _turn_on(db, org, since=_hours_ago(1))

    await _attribute(db, org, user, waiting)

    receipt_gmail_send.assert_not_awaited()


@pytest.mark.asyncio
async def test_a_receipt_older_than_the_limit_is_left_for_the_host(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user)
    await _turn_on(db, org, since=_dt.datetime.now(_dt.timezone.utc) - AUTO_SEND_MAX_AGE - _dt.timedelta(days=5))
    await _set_queued_at(db, txn_id, _dt.datetime.now(_dt.timezone.utc) - AUTO_SEND_MAX_AGE - _dt.timedelta(days=1))

    assert await receipt_auto_send_service.send_waiting_receipts() == 0

    receipt_gmail_send.assert_not_awaited()


@pytest.mark.asyncio
async def test_a_manual_send_racing_the_automatic_one_emails_once(
    db: AsyncSession, ids, monkeypatch: pytest.MonkeyPatch,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user)
    await _turn_on(db, org, since=_hours_ago(2))
    await _set_queued_at(db, txn_id, _hours_ago(1))
    release = asyncio.Event()
    in_gmail = asyncio.Event()

    async def _slow_send(*args: object, **kwargs: object) -> str:
        in_gmail.set()
        await release.wait()
        return "gmail-sent-1"

    gmail_send = AsyncMock(side_effect=_slow_send)
    monkeypatch.setattr(gmail_attachment_send_service, "send_message_with_attachment", gmail_send)

    automatic = asyncio.create_task(
        receipt_auto_send_service.send_queued_receipt(transaction_id=txn_id, organization_id=org.id)
    )
    await in_gmail.wait()
    with pytest.raises(ReceiptSendInProgressError):
        await _manual_send(org, user, txn_id)
    release.set()
    await automatic

    assert gmail_send.await_count == 1
    assert (await _row(db, txn_id)).status == "sent"


@pytest.mark.asyncio
async def test_a_manual_send_first_leaves_nothing_for_the_automatic_one(
    db: AsyncSession, ids, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user)
    await _turn_on(db, org, since=_hours_ago(2))
    await _set_queued_at(db, txn_id, _hours_ago(1))

    await _manual_send(org, user, txn_id)
    assert await receipt_auto_send_service.send_waiting_receipts() == 0
    await receipt_auto_send_service.send_queued_receipt(transaction_id=txn_id, organization_id=org.id)

    assert receipt_gmail_send.await_count == 1


@pytest.mark.asyncio
async def test_an_unknown_outcome_is_settled_against_gmail_never_sent_again(
    db: AsyncSession, ids, receipt_gmail_send, monkeypatch: pytest.MonkeyPatch,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user)
    await _turn_on(db, org, since=_hours_ago(2))
    await _set_queued_at(db, txn_id, _hours_ago(1))
    receipt_gmail_send.side_effect = GmailSendOutcomeUnknownError("timed out")

    await receipt_auto_send_service.send_queued_receipt(transaction_id=txn_id, organization_id=org.id)
    assert (await _row(db, txn_id)).status == "sending"
    assert receipt_gmail_send.await_count == 1

    # The claim is fresh and the first attempt is inside its backoff: the sweep leaves it be.
    assert await receipt_auto_send_service.send_waiting_receipts() == 0
    assert receipt_gmail_send.await_count == 1
    assert (await _row(db, txn_id)).status == "sending"

    # Once the backoff has passed and the claim is stale, the sweep looks: a claim still within the
    # stale window is left to the attempt that may be running.
    stale_at = _dt.datetime.now(_dt.timezone.utc) - GMAIL_SEND_CLAIM_STALE_AFTER - _dt.timedelta(minutes=1)
    await db.execute(
        update(PendingRentReceipt)
        .where(PendingRentReceipt.transaction_id == txn_id)
        .values(last_auto_send_attempt_at=_dt.datetime.now(_dt.timezone.utc) - AUTO_SEND_RETRY_DELAYS[0] - _dt.timedelta(minutes=1))
    )
    await db.commit()
    assert await receipt_auto_send_service.send_waiting_receipts() == 1
    assert receipt_gmail_send.await_count == 1
    assert (await _row(db, txn_id)).status == "sending"

    # Once stale, Gmail is searched for the Message-ID: found means sent, and nothing is emailed again.
    await db.execute(
        update(PendingRentReceipt)
        .where(PendingRentReceipt.transaction_id == txn_id)
        .values(
            send_claimed_at=stale_at,
            last_auto_send_attempt_at=_dt.datetime.now(_dt.timezone.utc) - AUTO_SEND_RETRY_DELAYS[1] - _dt.timedelta(minutes=1),
        )
    )
    await db.commit()
    monkeypatch.setattr(gmail_attachment_send_service, "find_sent_message_id", AsyncMock(return_value="gmail-found"))
    await receipt_auto_send_service.send_waiting_receipts()

    assert receipt_gmail_send.await_count == 1
    assert (await _row(db, txn_id)).status == "sent"


@pytest.mark.asyncio
async def test_the_receipt_is_dated_today_in_the_hosts_time_zone(monkeypatch: pytest.MonkeyPatch) -> None:
    candidate = AutoSendCandidate(
        transaction_id=uuid.uuid4(), organization_id=uuid.uuid4(), user_id=uuid.uuid4(),
        applicant_id=uuid.uuid4(), period_start_date=PERIOD_START, period_end_date=PERIOD_END,
    )
    # 03:00 UTC on the 22nd is still the 21st in Chicago, the default host zone.
    monkeypatch.setattr(
        receipt_auto_send_service, "_now",
        lambda: _dt.datetime(2026, 12, 22, 3, 0, tzinfo=_dt.timezone.utc),
    )

    assert await receipt_auto_send_service._issue_date(candidate) == _dt.date(2026, 12, 21)


@pytest.mark.asyncio
async def test_switching_it_on_again_keeps_the_first_moment(db: AsyncSession, ids) -> None:
    org, _ = ids
    first = _hours_ago(5)

    assert await organization_repo.enable_receipt_auto_send(db, org.id, since=first)
    assert not await organization_repo.enable_receipt_auto_send(db, org.id, since=_hours_ago(1))
    since = await organization_repo.get_receipt_auto_send_since(db, org.id)
    assert since is not None and since.replace(tzinfo=_dt.timezone.utc) == first

    await organization_repo.disable_receipt_auto_send(db, org.id)
    assert await organization_repo.get_receipt_auto_send_since(db, org.id) is None


@pytest.mark.asyncio
async def test_the_setting_is_off_until_a_host_turns_it_on(ids) -> None:
    org, _ = ids

    assert not await receipt_auto_send_settings_service.is_enabled(org.id)
    assert await receipt_auto_send_settings_service.set_enabled(organization_id=org.id, enabled=True)
    assert await receipt_auto_send_settings_service.is_enabled(org.id)
    assert not await receipt_auto_send_settings_service.set_enabled(organization_id=org.id, enabled=False)
    assert not await receipt_auto_send_settings_service.is_enabled(org.id)

