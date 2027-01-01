"""Auto-attribution verifies the payment (status -> approved).

The dashboard sums only ``status='approved'``. When the bank names the payer and
the auto-pipeline confidently attributes the row (learned payer alias or exact
name match), that attribution must promote it to ``approved`` — exactly as the
manual confirm/link paths do — so recurring rent reaches the dashboard without
the host re-approving every month. A payout email still unverified is not
promoted (see also ``test_email_rent_needs_confirmation``).

The negative case (fuzzy / unmatched) must NOT promote either: those go to the review
queue and stay ``unverified`` until the host confirms.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.properties.property import Property
from app.models.transactions.booking_statement import BookingStatement
from app.models.transactions.rent_attribution_review_queue import (
    RentAttributionReviewQueue,
)
from app.models.transactions.transaction import Transaction
from app.repositories.transactions import payer_alias_repo
from app.services.transactions.attribution_service import maybe_attribute_payment

_RECEIPT_PATCH = (
    "app.services.transactions.attribution_service.receipt_service"
    ".create_pending_receipt_in_session"
)


async def _make_applicant(db, org_id, user_id, name="Parker Example") -> Applicant:
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id,
        stage="lease_signed", legal_name=name,
    )
    db.add(applicant)
    await db.flush()
    return applicant


async def _make_unverified_txn(db, org_id, user_id, *, payer_name=None, description=None) -> Transaction:
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id,
        transaction_date=_dt.date(2026, 6, 1), tax_year=2026, amount="1595.00",
        transaction_type="income", category="uncategorized", status="unverified",
        is_manual=False, payer_name=payer_name, description=description,
    )
    db.add(txn)
    await db.flush()
    return txn


async def _status_of(db: AsyncSession, txn_id: uuid.UUID) -> str:
    return (
        await db.execute(select(Transaction.status).where(Transaction.id == txn_id))
    ).scalar_one()


@pytest.mark.asyncio
async def test_alias_auto_attribution_promotes_unverified_to_approved(db: AsyncSession):
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    parker = await _make_applicant(db, org_id, user_id, "Parker Example")
    await payer_alias_repo.upsert(
        db, user_id=user_id, organization_id=org_id,
        payer_name="Devon Example", applicant_id=parker.id, source="manual_link",
    )
    txn = await _make_unverified_txn(db, org_id, user_id, payer_name="Devon Example")

    with patch(_RECEIPT_PATCH, new_callable=AsyncMock):
        await maybe_attribute_payment(
            db, txn=txn, payer_name="Devon Example",
            organization_id=org_id, user_id=user_id,
            payer_confirmed_by_bank=True,
        )

    assert txn.applicant_id == parker.id
    assert txn.attribution_source == "auto_alias"
    assert await _status_of(db, txn.id) == "approved"


@pytest.mark.asyncio
async def test_exact_name_match_promotes_unverified_to_approved(db: AsyncSession):
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    parker = await _make_applicant(db, org_id, user_id, "Parker Example")
    txn = await _make_unverified_txn(db, org_id, user_id, payer_name="Parker Example")

    with patch(_RECEIPT_PATCH, new_callable=AsyncMock):
        await maybe_attribute_payment(
            db, txn=txn, payer_name="Parker Example",
            organization_id=org_id, user_id=user_id,
            payer_confirmed_by_bank=True,
        )

    assert txn.applicant_id == parker.id
    assert txn.attribution_source == "auto_exact"
    assert await _status_of(db, txn.id) == "approved"


@pytest.mark.asyncio
async def test_airbnb_payout_from_an_unknown_sender_is_only_proposed(db: AsyncSession):
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    prop = Property(id=uuid.uuid4(), organization_id=org_id, user_id=user_id, name="Beach House")
    stmt = BookingStatement(
        id=uuid.uuid4(), organization_id=org_id, property_id=prop.id, res_code="HM12345",
        check_in=_dt.date(2026, 5, 20), check_out=_dt.date(2026, 5, 25),
    )
    txn = await _make_unverified_txn(
        db, org_id, user_id, description="Payout for reservation HM12345"
    )
    db.add_all([prop, stmt])
    await db.flush()

    with patch(
        "app.services.transactions.airbnb_payout_attribution.listing_repo.list_by_channel",
        new_callable=AsyncMock, return_value=[],
    ):
        await maybe_attribute_payment(
            db, txn=txn, payer_name=None, organization_id=org_id, user_id=user_id,
            is_airbnb_payout=True,
            payer_confirmed_by_bank=False,
        )

    assert txn.property_id is None
    assert await _status_of(db, txn.id) == "unverified"
    review = (
        await db.execute(
            select(RentAttributionReviewQueue).where(RentAttributionReviewQueue.transaction_id == txn.id)
        )
    ).scalar_one()
    assert review.proposed_property_id == prop.id


@pytest.mark.asyncio
async def test_unmatched_payment_stays_unverified(db: AsyncSession):
    """No alias, no name candidate → review queue; status must NOT be promoted."""
    org_id, user_id = uuid.uuid4(), uuid.uuid4()
    txn = await _make_unverified_txn(db, org_id, user_id, payer_name="Nobody Known")

    with patch(_RECEIPT_PATCH, new_callable=AsyncMock) as receipt_mock:
        await maybe_attribute_payment(
            db, txn=txn, payer_name="Nobody Known",
            organization_id=org_id, user_id=user_id,
            payer_confirmed_by_bank=True,
        )

    assert txn.applicant_id is None
    receipt_mock.assert_not_awaited()
    assert await _status_of(db, txn.id) == "unverified"
    review = (
        await db.execute(
            select(RentAttributionReviewQueue).where(
                RentAttributionReviewQueue.transaction_id == txn.id
            )
        )
    ).scalar_one()
    assert review.confidence == "unmatched"
