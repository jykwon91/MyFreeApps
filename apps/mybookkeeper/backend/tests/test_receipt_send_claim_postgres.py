"""A send's claim re-reads the payment under its lock, on the real database.

Releasing a claim puts the receipt back to ``pending`` without re-resolving its lease and
period, so an edit made while it was ``sending`` (or by a path that never refreshes the
receipt) leaves the row on the old house. The claim realigns the row it just claimed with the
payment as filed now. A claim abandoned because the payment moved must leave nothing behind.
Needs Postgres (``MBK_TEST_POSTGRES_URL``, migrated to head); skipped otherwise. The
``unit_of_work`` used is the app's own recipe (a session with ``begin()``: commit on success,
roll back on an exception) over the test database.
"""
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from datetime import date
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.leases.rent_receipt_sequence import RentReceiptSequence
from app.models.transactions.transaction import Transaction
from app.services.leases import receipt_claim_settlement, receipt_send_service
from app.services.leases.exceptions import ReceiptRefiledError
from app.services.leases.receipt_claim_settlement import discard_attempt
from app.services.leases.receipt_refresh import refresh_open_receipt
from tests.receipt_postgres_support import Seeded, claim, open_seeded, receipt_of
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

pytestmark = requires_postgres


class _Stop(Exception):
    pass


@pytest_asyncio.fixture()
async def seeded() -> AsyncIterator[Seeded]:
    async with open_seeded(POSTGRES_URL or "") as seeded_payment:
        yield seeded_payment


@pytest.fixture(autouse=True)
def _services_use_the_test_database(seeded: Seeded) -> Iterator[None]:
    @asynccontextmanager
    async def unit_of_work() -> AsyncIterator[AsyncSession]:
        async with seeded.ws.sessions() as db, db.begin():
            yield db

    with patch.object(receipt_send_service, "unit_of_work", unit_of_work), \
            patch.object(receipt_claim_settlement, "unit_of_work", unit_of_work):
        yield


async def _send(seeded: Seeded, house, pdf: MagicMock, *, automatic: bool) -> None:
    ctx = SimpleNamespace(
        receipt=await receipt_of(seeded), property_id=house, applicant_id=(await receipt_of(seeded)).applicant_id, integration=SimpleNamespace(), lease_id=seeded.later_lease,
        tenant_name="Sam", tenant_email="sam@example.com", property_address="NEW HOUSE ADDRESS", landlord_name="Host",
    )
    with patch.object(receipt_send_service, "_load_context", AsyncMock(return_value=ctx)), \
            patch.object(receipt_send_service.gmail_mailbox, "ensure_gmail_address", AsyncMock(return_value="h@x.com")), \
            patch.object(receipt_send_service, "generate_receipt_pdf", pdf):
        await receipt_send_service.send_receipt(
            transaction_id=seeded.transaction_id, organization_id=seeded.ws.org_id, user_id=seeded.ws.user_id,
            period_start=date(2026, 1, 1), period_end=date(2026, 1, 31), payment_method=None,
            today=date(2026, 7, 2), automatic=automatic,
        )


async def _sequence_rows(seeded: Seeded) -> int:
    async with seeded.ws.sessions() as db:
        return (await db.execute(select(func.count()).select_from(RentReceiptSequence))).scalar_one()


async def _edit_the_house_while_sending(seeded: Seeded) -> None:
    """Claim, then move the payment (the refresh skips a sending receipt), then release the claim."""
    ws = seeded.ws
    claimed = await claim(seeded)
    assert claimed is not None
    async with ws.sessions() as db, db.begin():
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        txn.property_id = ws.new_house
        await db.flush()
        await refresh_open_receipt(db, txn=txn, organization_id=ws.org_id)
    await discard_attempt(
        receipt_id=claimed.id, organization_id=ws.org_id, send_message_id="<m@x>", attachment_id=None,
    )
    stale = await receipt_of(seeded)
    assert (stale.status, stale.signed_lease_id) == ("pending", seeded.earlier_lease)


@pytest.mark.asyncio
async def test_an_automatic_send_after_an_edit_made_while_sending_uses_the_new_houses_lease_and_period(
    seeded: Seeded,
) -> None:
    await _edit_the_house_while_sending(seeded)
    pdf = MagicMock(side_effect=_Stop)

    with pytest.raises(_Stop):
        await _send(seeded, seeded.ws.new_house, pdf, automatic=True)

    data = pdf.call_args.args[0]
    assert (data.period_start, data.period_end) == (date(2026, 7, 1), date(2026, 7, 31))
    # The failed attempt released its claim; the row it wrote the new lease onto is the one it releases.
    receipt = await receipt_of(seeded)
    assert (receipt.signed_lease_id, receipt.period_start_date, receipt.period_end_date) == (
        seeded.later_lease, date(2026, 7, 1), date(2026, 7, 31),
    )


@pytest.mark.asyncio
async def test_a_manual_send_after_that_edit_is_refused_and_the_row_is_corrected(seeded: Seeded) -> None:
    await _edit_the_house_while_sending(seeded)
    pdf = MagicMock()

    with pytest.raises(ReceiptRefiledError):
        await _send(seeded, seeded.ws.new_house, pdf, automatic=False)

    pdf.assert_not_called()
    receipt = await receipt_of(seeded)
    assert (receipt.status, receipt.send_message_id, receipt.signed_lease_id) == ("pending", None, seeded.later_lease)
    assert await _sequence_rows(seeded) == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("automatic", [True, False])
async def test_a_send_prepared_for_another_house_rolls_its_claim_back(seeded: Seeded, automatic: bool) -> None:
    """The payment is at the old house; the context was built for the new one."""
    pdf = MagicMock()

    with pytest.raises(ReceiptRefiledError):
        await _send(seeded, seeded.ws.new_house, pdf, automatic=automatic)

    pdf.assert_not_called()
    receipt = await receipt_of(seeded)
    assert (receipt.status, receipt.send_message_id, receipt.auto_send_attempts) == ("pending", None, 0)
    assert receipt.last_auto_send_attempt_at is None
    assert await _sequence_rows(seeded) == 0, "the house check must run before a receipt number is taken"
