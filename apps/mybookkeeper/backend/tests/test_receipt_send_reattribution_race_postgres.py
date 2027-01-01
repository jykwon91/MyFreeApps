"""A payment re-attributed to a roommate between the send's context load and its claim is refused, on the real database.

The send read tenant A's name, email and address, then the payment moved to tenant B (the refresh moves the
receipt row to B and B's lease). The claim must notice and roll back, manual or automatic: nothing is emailed
and the row stays pending, so the next send names B. Needs Postgres: ``MBK_TEST_POSTGRES_URL`` set to an asyncpg
URL of a database migrated with ``alembic upgrade head``.
"""
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.transaction import Transaction
from app.services.leases import receipt_send_service
from app.services.leases.exceptions import ReceiptRefiledError
from app.services.leases.receipt_refresh import refresh_open_receipt
from tests.receipt_postgres_support import PAID, Seeded, add_second_tenant, open_seeded, receipt_of
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

pytestmark = requires_postgres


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
            patch.object(receipt_send_service, "AsyncSessionLocal", seeded.ws.sessions):
        yield


@pytest.mark.asyncio
@pytest.mark.parametrize("automatic", [False, True])
async def test_a_payment_moved_to_another_tenant_mid_send_is_refused_and_nothing_is_sent(
    seeded: Seeded, automatic: bool,
) -> None:
    ws = seeded.ws
    roommate = await add_second_tenant(seeded)

    async def reattribute_then_connect(*_args: object, **_kwargs: object) -> str:
        async with ws.sessions() as db, db.begin():
            txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
            txn.applicant_id = roommate.applicant_id
            await db.flush()
            await refresh_open_receipt(db, txn=txn, organization_id=ws.org_id)
        return "host@example.com"

    gmail_send, pdf = AsyncMock(return_value="gmail-id"), MagicMock(return_value=b"%PDF-1.4")
    integration = SimpleNamespace(id=uuid.uuid4())
    with patch.object(receipt_send_service.integration_repo, "get_by_org_and_provider", AsyncMock(return_value=integration)), \
         patch.object(receipt_send_service, "receipt_gmail_state", lambda _i: "ready"), \
         patch.object(receipt_send_service.gmail_mailbox, "ensure_gmail_address", reattribute_then_connect), \
         patch.object(receipt_send_service, "generate_receipt_pdf", pdf), \
         patch.object(receipt_send_service.gmail_attachment_send_service, "send_message_with_attachment", gmail_send), \
         pytest.raises(ReceiptRefiledError):
        await receipt_send_service.send_receipt(
            transaction_id=seeded.transaction_id, organization_id=ws.org_id, user_id=ws.user_id,
            period_start=PAID, period_end=PAID.replace(day=15), payment_method=None, today=PAID, automatic=automatic,
        )

    gmail_send.assert_not_called()
    pdf.assert_not_called()
    receipt = await receipt_of(seeded)
    assert (receipt.status, receipt.send_message_id, receipt.applicant_id, receipt.signed_lease_id) == (
        "pending", None, roommate.applicant_id, roommate.lease_id,
    )
