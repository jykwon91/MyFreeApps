"""Confirming a payout against a property replaces any split the row had, like every other way of naming a property."""
import datetime as _dt
import uuid
from decimal import Decimal
from unittest.mock import patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.properties.property import Property
from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.models.transactions.transaction import Transaction
from app.services.transactions.attribution_service import confirm_review
from app.services.transactions.property_split_service import apply_split
from tests.test_attribution_service_payer_alias import _make_fake_uow


@pytest.mark.asyncio
async def test_confirming_a_property_ends_the_split(db: AsyncSession) -> None:
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    houses = [
        Property(id=uuid.uuid4(), organization_id=org_id, user_id=user_id, name=name, address=name)
        for name in ("6732 Peerless", "6734 Peerless", "6738 Peerless")
    ]
    db.add_all(houses)
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id,
        transaction_date=_dt.date(2026, 5, 1), tax_year=2026, amount=Decimal("90.00"),
        transaction_type="income", category="uncategorized", status="needs_review", is_manual=False,
    )
    db.add(txn)
    await db.flush()
    await apply_split(db, txn, [(house.id, Decimal("30.00")) for house in houses])
    review = RentAttributionReviewQueue(
        id=uuid.uuid4(), user_id=user_id, organization_id=org_id,
        transaction_id=txn.id, proposed_applicant_id=None, confidence="unmatched", status="pending",
    )
    db.add(review)
    await db.flush()
    assert len(txn.property_splits) == 3

    with patch("app.services.transactions.attribution_service.unit_of_work", _make_fake_uow(db)):
        await confirm_review(review_id=review.id, organization_id=org_id, user_id=user_id, property_id=houses[0].id)
    await db.flush()

    assert (txn.property_id, txn.property_splits) == (houses[0].id, [])
