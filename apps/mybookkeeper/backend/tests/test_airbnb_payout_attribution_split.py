"""Attributing a payout to a property ends any split it had, like every other way of naming one."""
import datetime as _dt
import uuid
from decimal import Decimal
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.properties.property import Property
from app.models.transactions.booking_statement import BookingStatement
from app.models.transactions.transaction import Transaction
from app.services.transactions.attribution_service import maybe_attribute_payment
from app.services.transactions.property_split_service import apply_split


@pytest.mark.asyncio
async def test_auto_attribution_ends_the_split(db: AsyncSession) -> None:
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    houses = [
        Property(id=uuid.uuid4(), organization_id=org_id, user_id=user_id, name=name, address=name)
        for name in ("Beach House", "City Loft")
    ]
    statement = BookingStatement(
        id=uuid.uuid4(), organization_id=org_id, property_id=houses[0].id, res_code="HM12345",
        check_in=_dt.date(2026, 4, 20), check_out=_dt.date(2026, 4, 25),
    )
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id,
        transaction_date=_dt.date(2026, 5, 1), tax_year=2026, amount=Decimal("100.00"),
        transaction_type="income", category="uncategorized", status="needs_review", is_manual=False,
        description="Payout for reservation HM12345",
    )
    db.add_all([*houses, statement, txn])
    await db.flush()
    await apply_split(db, txn, [(house.id, Decimal("50.00")) for house in houses])
    assert len(txn.property_splits) == 2

    with patch(
        "app.services.transactions.airbnb_payout_attribution.listing_repo.list_by_channel",
        new_callable=AsyncMock, return_value=[],
    ):
        await maybe_attribute_payment(
            db, txn=txn, payer_name=None, organization_id=org_id, user_id=user_id,
            is_airbnb_payout=True,
        )
    await db.flush()

    assert (txn.property_id, txn.property_splits) == (houses[0].id, [])
