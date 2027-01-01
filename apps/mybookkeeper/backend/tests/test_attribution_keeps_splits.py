"""An automatic match fills in a missing property; it never overwrites a placement already made.

A split row has no ``property_id`` but is placed: its shares are a person's (or
their payee rule's) allocation. A tenant or Airbnb match that names one property
must leave them alone. Only a person choosing a property ends a split.
"""
import datetime as _dt
import uuid
from decimal import Decimal
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.properties.property import Property
from app.models.transactions.booking_statement import BookingStatement
from app.models.transactions.transaction import Transaction
from app.repositories.transactions import payer_alias_repo
from app.services.transactions.attribution_service import maybe_attribute_payment
from app.services.transactions.property_split_service import apply_split

_RECEIPT_PATCH = (
    "app.services.transactions.attribution_service.receipt_service.create_pending_receipt_in_session"
)
_LEASE_PROPERTY_PATCH = "app.services.transactions.attribution_service._get_property_id_for_applicant"
_LISTINGS_PATCH = "app.services.transactions.airbnb_payout_attribution.listing_repo.list_by_channel"


async def _houses(db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID) -> list[Property]:
    houses = [
        Property(id=uuid.uuid4(), organization_id=org_id, user_id=user_id, name=name, address=name)
        for name in ("Beach House", "City Loft")
    ]
    db.add_all(houses)
    await db.flush()
    return houses


async def _income(
    db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID, *, description: str | None = None,
    payer_name: str | None = None,
) -> Transaction:
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id,
        transaction_date=_dt.date(2026, 5, 1), tax_year=2026, amount=Decimal("100.00"),
        transaction_type="income", category="uncategorized", status="needs_review", is_manual=False,
        description=description, payer_name=payer_name,
    )
    db.add(txn)
    await db.flush()
    return txn


async def _split_in_two(db: AsyncSession, txn: Transaction, houses: list[Property]) -> None:
    await apply_split(db, txn, [(house.id, Decimal("50.00")) for house in houses])
    assert len(txn.property_splits) == 2


async def _applicant(db: AsyncSession, org_id: uuid.UUID, user_id: uuid.UUID) -> Applicant:
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id, stage="lease_signed", legal_name="Parker Example",
    )
    db.add(applicant)
    await db.flush()
    return applicant


async def _attribute_payout(db: AsyncSession, txn: Transaction, org_id: uuid.UUID, user_id: uuid.UUID) -> None:
    txn.status = "approved"  # a payout from a trusted sender
    with patch(_LISTINGS_PATCH, new_callable=AsyncMock, return_value=[]):
        await maybe_attribute_payment(
            db, txn=txn, payer_name=None, organization_id=org_id, user_id=user_id, is_airbnb_payout=True,
            payer_confirmed_by_bank=False,
        )
    await db.flush()


@pytest.mark.asyncio
async def test_airbnb_auto_attribution_keeps_the_split(db: AsyncSession) -> None:
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    houses = await _houses(db, org_id, user_id)
    db.add(BookingStatement(
        id=uuid.uuid4(), organization_id=org_id, property_id=houses[0].id, res_code="HM12345",
        check_in=_dt.date(2026, 4, 20), check_out=_dt.date(2026, 4, 25),
    ))
    txn = await _income(db, org_id, user_id, description="Payout for reservation HM12345")
    await _split_in_two(db, txn, houses)

    await _attribute_payout(db, txn, org_id, user_id)

    assert txn.property_id is None
    assert sorted(share.property_id for share in txn.property_splits) == sorted(h.id for h in houses)
    assert txn.attribution_source == "auto_exact"


@pytest.mark.asyncio
async def test_airbnb_auto_attribution_still_places_an_unplaced_row(db: AsyncSession) -> None:
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    houses = await _houses(db, org_id, user_id)
    db.add(BookingStatement(
        id=uuid.uuid4(), organization_id=org_id, property_id=houses[0].id, res_code="HM12345",
        check_in=_dt.date(2026, 4, 20), check_out=_dt.date(2026, 4, 25),
    ))
    txn = await _income(db, org_id, user_id, description="Payout for reservation HM12345")

    await _attribute_payout(db, txn, org_id, user_id)

    assert (txn.property_id, txn.property_splits) == (houses[0].id, [])


@pytest.mark.asyncio
async def test_exact_name_match_keeps_the_split(db: AsyncSession) -> None:
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    houses = await _houses(db, org_id, user_id)
    applicant = await _applicant(db, org_id, user_id)
    txn = await _income(db, org_id, user_id, payer_name="Parker Example")
    await _split_in_two(db, txn, houses)

    with patch(_RECEIPT_PATCH, new_callable=AsyncMock), patch(
        _LEASE_PROPERTY_PATCH, new_callable=AsyncMock, return_value=houses[0].id,
    ):
        await maybe_attribute_payment(
            db, txn=txn, payer_name="Parker Example", organization_id=org_id, user_id=user_id,
            payer_confirmed_by_bank=True,
        )
    await db.flush()

    assert txn.applicant_id == applicant.id
    assert txn.attribution_source == "auto_exact"
    assert txn.property_id is None
    assert len(txn.property_splits) == 2


@pytest.mark.asyncio
async def test_learned_alias_match_keeps_the_split(db: AsyncSession) -> None:
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    houses = await _houses(db, org_id, user_id)
    applicant = await _applicant(db, org_id, user_id)
    await payer_alias_repo.upsert(
        db, user_id=user_id, organization_id=org_id,
        payer_name="Devon Example", applicant_id=applicant.id, source="manual_link",
    )
    txn = await _income(db, org_id, user_id, payer_name="Devon Example")
    await _split_in_two(db, txn, houses)

    with patch(_RECEIPT_PATCH, new_callable=AsyncMock), patch(
        _LEASE_PROPERTY_PATCH, new_callable=AsyncMock, return_value=houses[0].id,
    ):
        await maybe_attribute_payment(
            db, txn=txn, payer_name="Devon Example", organization_id=org_id, user_id=user_id,
            payer_confirmed_by_bank=True,
        )
    await db.flush()

    assert txn.attribution_source == "auto_alias"
    assert txn.property_id is None
    assert len(txn.property_splits) == 2


@pytest.mark.asyncio
async def test_exact_name_match_still_places_an_unplaced_row(db: AsyncSession) -> None:
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    houses = await _houses(db, org_id, user_id)
    await _applicant(db, org_id, user_id)
    txn = await _income(db, org_id, user_id, payer_name="Parker Example")

    with patch(_RECEIPT_PATCH, new_callable=AsyncMock), patch(
        _LEASE_PROPERTY_PATCH, new_callable=AsyncMock, return_value=houses[0].id,
    ):
        await maybe_attribute_payment(
            db, txn=txn, payer_name="Parker Example", organization_id=org_id, user_id=user_id,
            payer_confirmed_by_bank=True,
        )

    assert (txn.property_id, txn.property_splits) == (houses[0].id, [])
