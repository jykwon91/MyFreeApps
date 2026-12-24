"""A send realigns the receipt it claims with the payment as it is filed now.

The queued receipt names a lease and period fixed when it was created. When the payment was
re-filed under another house without the receipt following (a payee rule, a bulk update, an
edit made while a claim was out), the claim re-resolves them from the payment. A manual send
whose lease moved is refused once, with the row already corrected, so the host sends again from
the new period; a lease that did not move keeps the host's period; a receipt queued before any
lease existed just gains one. Dates are fixed.
"""
import datetime as _dt
import uuid
from unittest.mock import MagicMock

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.leases.rent_receipt_sequence import RentReceiptSequence
from app.models.leases.signed_lease import SignedLease
from app.models.organization.organization import Organization
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.services.leases import receipt_send_service
from app.services.leases.exceptions import ReceiptRefiledError
from tests.receipt_seed import PERIOD_END, PERIOD_START
from tests.receipt_seed import seed_receipt as _seed
from tests.test_receipt_send_service import _count, _row, _send

pytestmark = pytest.mark.usefixtures("receipt_sessions")

D = _dt.date


@pytest.fixture
def ids(test_org: Organization, test_user: User) -> tuple[Organization, User]:
    return test_org, test_user


async def _two_houses(db: AsyncSession, org: Organization, user: User, txn_id: uuid.UUID, *, receipt_on_old: bool):
    """The seeded lease moves to house A and a later one starts at house B, where the payment is filed."""
    old_lease = (await db.execute(select(SignedLease))).scalar_one()
    house_a, house_b = (
        Property(id=uuid.uuid4(), organization_id=org.id, user_id=user.id, name=name, address=f"1 {name} Street")
        for name in ("A", "B")
    )
    db.add_all([house_a, house_b])
    await db.flush()
    old_lease.property_id = house_a.id
    old_lease.ends_on = D(2026, 7, 15)
    new_lease = SignedLease(
        id=uuid.uuid4(), user_id=user.id, organization_id=org.id, applicant_id=old_lease.applicant_id,
        property_id=house_b.id, kind="imported", status="active", starts_on=D(2026, 6, 1), ends_on=D(2027, 5, 31),
    )
    db.add(new_lease)
    txn = (await db.execute(select(Transaction).where(Transaction.id == txn_id))).scalar_one()
    txn.property_id = house_b.id
    row = await _row(db, txn_id)
    row.signed_lease_id = old_lease.id if receipt_on_old else new_lease.id
    await db.commit()
    return old_lease, new_lease


async def test_a_manual_send_whose_lease_moved_is_refused_once_and_the_retry_goes_out_with_no_gap(
    db: AsyncSession, ids, receipt_storage, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user)
    _, new_lease = await _two_houses(db, org, user, txn_id, receipt_on_old=True)

    with pytest.raises(ReceiptRefiledError):
        await _send(org, user, txn_id)

    row = await _row(db, txn_id)
    assert (row.status, row.send_message_id, row.signed_lease_id) == ("pending", None, new_lease.id)
    assert await _count(db, RentReceiptSequence) == 0
    receipt_gmail_send.assert_not_awaited()

    result = await _send(org, user, txn_id)

    assert result.receipt_number.endswith("0001")
    assert (await db.execute(select(RentReceiptSequence.last_number))).scalar_one() == 1
    assert receipt_gmail_send.await_count == 1


async def test_a_lease_that_did_not_move_keeps_the_hosts_period(
    db: AsyncSession, ids, receipt_storage, receipt_gmail_send, monkeypatch: pytest.MonkeyPatch,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user)
    await _two_houses(db, org, user, txn_id, receipt_on_old=False)
    real = receipt_send_service.generate_receipt_pdf
    spy = MagicMock(side_effect=real)
    monkeypatch.setattr(receipt_send_service, "generate_receipt_pdf", spy)

    await _send(org, user, txn_id)

    data = spy.call_args.args[0]
    assert (data.period_start, data.period_end) == (PERIOD_START, PERIOD_END)


async def test_a_receipt_queued_before_any_lease_just_gains_one(
    db: AsyncSession, ids, receipt_storage, receipt_gmail_send,
) -> None:
    org, user = ids
    txn_id = await _seed(db, org=org, user=user)
    lease = (await db.execute(select(SignedLease))).scalar_one()
    assert (await _row(db, txn_id)).signed_lease_id is None

    await _send(org, user, txn_id)

    assert (await _row(db, txn_id)).signed_lease_id == lease.id
    assert receipt_gmail_send.await_count == 1
