"""A receipt prints the address of the house the payment is filed under.

A lease that names no house stands in for the payment's house, and the tenant's inquiry came in
through a listing at another house. The receipt must print the payment's own house, not the inquiry
listing's. Dates are fixed.
"""
import datetime as _dt
import uuid
from decimal import Decimal

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.inquiries.inquiry import Inquiry
from app.models.leases.signed_lease import SignedLease
from app.models.listings.listing import Listing
from app.models.properties.property import Property
from app.services.leases.receipt_address_resolver import resolve_property_address

ORG = uuid.uuid4()
USER = uuid.uuid4()
ON = _dt.date(2025, 7, 1)


async def _house(db: AsyncSession, street: str) -> Property:
    prop = Property(id=uuid.uuid4(), organization_id=ORG, user_id=USER, name=street, address=f"1 {street} Street")
    db.add(prop)
    await db.flush()
    return prop


async def _tenant_from_inquiry_at(db: AsyncSession, inquiry_house: Property, *, lease_house: Property | None) -> Applicant:
    listing = Listing(
        id=uuid.uuid4(), organization_id=ORG, user_id=USER, property_id=inquiry_house.id,
        title="Room", monthly_rate=Decimal("1000.00"), room_type="private_room", status="active", amenities=[],
    )
    db.add(listing)
    await db.flush()
    inquiry = Inquiry(
        id=uuid.uuid4(), organization_id=ORG, user_id=USER, source="direct", stage="new",
        listing_id=listing.id, received_at=_dt.datetime(2025, 1, 1, tzinfo=_dt.timezone.utc),
    )
    db.add(inquiry)
    await db.flush()
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=ORG, user_id=USER, stage="lease_signed",
        legal_name="Sam Rivera", inquiry_id=inquiry.id,
    )
    db.add(applicant)
    await db.flush()
    db.add(SignedLease(
        id=uuid.uuid4(), user_id=USER, organization_id=ORG, applicant_id=applicant.id,
        property_id=lease_house.id if lease_house else None, kind="imported", status="active",
        starts_on=_dt.date(2025, 1, 1), ends_on=_dt.date(2025, 12, 31),
    ))
    await db.flush()
    return applicant


async def _address(db: AsyncSession, applicant: Applicant, placed: uuid.UUID | None) -> str:
    address, _ = await resolve_property_address(
        db, applicant_id=applicant.id, organization_id=ORG, user_id=USER, on=ON, property_id=placed,
    )
    return address


@pytest.mark.asyncio
async def test_a_house_less_lease_prints_the_payments_house_not_the_inquiry_listings(db: AsyncSession) -> None:
    inquiry_house, paid_house = await _house(db, "Inquiry"), await _house(db, "Paid")
    applicant = await _tenant_from_inquiry_at(db, inquiry_house, lease_house=None)

    assert await _address(db, applicant, paid_house.id) == paid_house.address


@pytest.mark.asyncio
async def test_a_payment_with_no_house_still_prints_the_inquiry_listings_house(db: AsyncSession) -> None:
    inquiry_house = await _house(db, "Inquiry")
    applicant = await _tenant_from_inquiry_at(db, inquiry_house, lease_house=None)

    assert await _address(db, applicant, None) == inquiry_house.address


@pytest.mark.asyncio
async def test_a_lease_at_the_payments_house_prints_that_house(db: AsyncSession) -> None:
    inquiry_house, paid_house = await _house(db, "Inquiry"), await _house(db, "Paid")
    applicant = await _tenant_from_inquiry_at(db, inquiry_house, lease_house=paid_house)

    assert await _address(db, applicant, paid_house.id) == paid_house.address
