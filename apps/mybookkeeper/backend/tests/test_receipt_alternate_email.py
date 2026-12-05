"""A rent receipt goes to the tenant's alternate email as well.

It is one message addressed to both, so Gmail takes it or refuses it for both
and the receipt is still sent at most once.
"""
from __future__ import annotations

import uuid
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.services.leases import receipt_send_service, receipt_service
from app.services.leases.exceptions import ReceiptAlreadySentError
from tests.receipt_seed import CLIENT_TODAY, PERIOD_END, PERIOD_START, seed_receipt

pytestmark = pytest.mark.usefixtures("receipt_sessions", "receipt_storage")

MAIN = "andrew@example.com"
SECOND = "andrew.le@work.example"


async def _seed(
    db: AsyncSession, org: Organization, user: User, *, main: str | None, second: str | None,
) -> uuid.UUID:
    txn_id = await seed_receipt(db, org=org, user=user, tenant_email=None)
    txn = await db.get(Transaction, txn_id)
    assert txn is not None
    await db.execute(
        update(Applicant)
        .where(Applicant.id == txn.applicant_id)
        .values(contact_email=main, alternate_contact_email=second)
    )
    await db.commit()
    return txn_id


async def _send(org: Organization, user: User, txn_id: uuid.UUID) -> None:
    await receipt_send_service.send_receipt(
        transaction_id=txn_id, organization_id=org.id, user_id=user.id,
        period_start=PERIOD_START, period_end=PERIOD_END, payment_method=None,
        today=CLIENT_TODAY,
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("main", "second", "recipients"),
    [
        (MAIN, SECOND, (MAIN, SECOND)),
        (None, SECOND, (SECOND,)),
        (MAIN, MAIN.upper(), (MAIN,)),
        (MAIN, None, (MAIN,)),
    ],
)
async def test_one_message_goes_to_each_address_once(
    db: AsyncSession, test_org: Organization, test_user: User, receipt_gmail_send: AsyncMock,
    main: str | None, second: str | None, recipients: tuple[str, ...],
) -> None:
    txn_id = await _seed(db, test_org, test_user, main=main, second=second)
    listing = await receipt_service.get_pending_receipt_list(
        organization_id=test_org.id, user_id=test_user.id, limit=10, offset=0,
    )
    assert listing.items[0].send_blocker is None

    await _send(test_org, test_user, txn_id)
    with pytest.raises(ReceiptAlreadySentError):
        await _send(test_org, test_user, txn_id)

    receipt_gmail_send.assert_awaited_once()
    assert receipt_gmail_send.await_args.kwargs["to_addresses"] == recipients
