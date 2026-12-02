"""The Plaid sync locks the rows it updates in id order, like every other transaction-locking path."""
import datetime as dt
import uuid
from decimal import Decimal

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.plaid_constants import PLAID_EXTERNAL_SOURCE
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories.transactions import plaid_transaction_repo
from tests import test_transaction_routes as routes

org = routes.org
owner = routes.owner


def _plaid_row(org: Organization, owner: User, external_id: str, **fields: object) -> Transaction:
    values: dict[str, object] = {
        "id": uuid.uuid4(), "organization_id": org.id, "user_id": owner.id,
        "transaction_date": dt.date(2026, 6, 1), "tax_year": 2026, "vendor": "Home Depot",
        "amount": Decimal("10.00"), "transaction_type": "expense", "category": "maintenance",
        "status": "approved", "external_source": PLAID_EXTERNAL_SOURCE, "external_id": external_id,
        "tags": [],
    }
    values.update(fields)
    return Transaction(**values)


@pytest.mark.asyncio
async def test_the_locked_rows_come_back_in_id_order(db: AsyncSession, org: Organization, owner: User) -> None:
    rows = [_plaid_row(org, owner, f"plaid-{n}") for n in range(8)]
    db.add_all(rows)
    await db.commit()

    locked = await plaid_transaction_repo.lock_live_by_plaid_ids(
        db, organization_id=org.id, transaction_ids=[f"plaid-{n}" for n in reversed(range(8))],
    )

    assert [row.id for row in locked] == sorted(row.id for row in rows)


@pytest.mark.asyncio
async def test_a_deleted_row_is_not_locked(db: AsyncSession, org: Organization, owner: User) -> None:
    live = _plaid_row(org, owner, "plaid-live")
    gone = _plaid_row(org, owner, "plaid-gone", deleted_at=dt.datetime(2026, 6, 2, tzinfo=dt.timezone.utc))
    db.add_all([live, gone])
    await db.commit()

    locked = await plaid_transaction_repo.lock_live_by_plaid_ids(
        db, organization_id=org.id, transaction_ids=["plaid-live", "plaid-gone"],
    )

    assert [row.id for row in locked] == [live.id]
