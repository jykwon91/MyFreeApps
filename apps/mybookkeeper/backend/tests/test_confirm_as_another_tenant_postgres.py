"""Confirming a payment as a different tenant than the one it is attributed to, on the real database.

The house the host picks and the receipt's lease are resolved against the tenant being confirmed,
never the tenant the payment was attributed to before: ``txn.applicant_id`` is set before the
house is placed. A receipt a send already claimed keeps its tenant and lease. Needs Postgres:
``MBK_TEST_POSTGRES_URL`` set to an asyncpg URL of a database migrated with ``alembic upgrade head``.
Skipped otherwise.
"""
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.models.transactions.transaction import Transaction
from app.services.leases import receipt_refresh
from app.services.transactions import attribution_service
from tests.receipt_postgres_support import (
    SecondTenant, Seeded, add_second_tenant, claim as _claim, open_seeded, receipt_of as _receipt,
)
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

pytestmark = requires_postgres


@pytest_asyncio.fixture()
async def seeded() -> AsyncIterator[Seeded]:
    async with open_seeded(POSTGRES_URL or "") as seeded_payment:
        yield seeded_payment


@pytest.fixture(autouse=True)
def _confirm_uses_the_test_database(seeded: Seeded):
    @asynccontextmanager
    async def unit_of_work() -> AsyncIterator[AsyncSession]:
        async with seeded.ws.sessions() as db, db.begin():
            yield db

    with patch.object(attribution_service, "unit_of_work", unit_of_work):
        yield


async def _queue_row(seeded: Seeded) -> uuid.UUID:
    ws = seeded.ws
    row_id = uuid.uuid4()
    async with ws.sessions() as db, db.begin():
        db.add(RentAttributionReviewQueue(
            id=row_id, user_id=ws.user_id, organization_id=ws.org_id, transaction_id=seeded.transaction_id,
            confidence="fuzzy", status="pending",
        ))
    return row_id


async def _confirm(seeded: Seeded, other: SecondTenant, *, house: uuid.UUID | None = None) -> None:
    await attribution_service.confirm_review(
        review_id=await _queue_row(seeded), organization_id=seeded.ws.org_id, user_id=seeded.ws.user_id,
        applicant_id=other.applicant_id, property_id=house,
    )


@pytest.mark.asyncio
async def test_confirming_as_another_tenant_with_a_picked_house_resolves_only_against_that_tenant(seeded: Seeded) -> None:
    ws = seeded.ws
    other = await add_second_tenant(seeded, house=ws.new_house)
    resolved_for: list[uuid.UUID] = []
    real = receipt_refresh.resolve_lease_and_period

    async def spy(*args: object, **kwargs: object):
        resolved_for.append(kwargs["applicant_id"])  # type: ignore[arg-type]
        return await real(*args, **kwargs)  # type: ignore[arg-type]

    with patch.object(receipt_refresh, "resolve_lease_and_period", spy):
        await _confirm(seeded, other, house=ws.new_house)

    assert resolved_for and set(resolved_for) == {other.applicant_id}
    receipt = await _receipt(seeded)
    assert (receipt.applicant_id, receipt.signed_lease_id) == (other.applicant_id, other.lease_id)
    async with ws.sessions() as db:
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
    assert (txn.applicant_id, txn.property_id) == (other.applicant_id, ws.new_house)


@pytest.mark.asyncio
async def test_a_receipt_a_send_claimed_keeps_its_tenant_and_lease_when_the_payment_is_confirmed_for_another(
    seeded: Seeded,
) -> None:
    ws = seeded.ws
    other = await add_second_tenant(seeded, house=ws.new_house)
    original = (await _receipt(seeded)).applicant_id
    assert await _claim(seeded) is not None

    await _confirm(seeded, other, house=ws.new_house)

    receipt = await _receipt(seeded)
    assert (receipt.status, receipt.applicant_id, receipt.signed_lease_id) == ("sending", original, seeded.earlier_lease)
