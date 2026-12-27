"""A receipt names the house, lease and period the rent was filed under.

Property attribution, the receipt address and the receipt period all choose a
lease with ``lease_selection.leases_for_date``, so back-rent in an old lease
gets that lease's house on its receipt, and overlapping terms resolve to one
lease everywhere. Dates are fixed.
"""
import datetime as _dt
import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.properties.property import Property
from app.services.leases.listing_resolution import resolve_property_id_for_applicant
from app.services.leases.receipt_address_resolver import ADDRESS_FALLBACK, resolve_property_address
from app.services.leases.receipt_period_resolver import resolve_lease_and_period

D = _dt.date
_CREATED = _dt.datetime(2025, 1, 1, tzinfo=_dt.timezone.utc)


@pytest.fixture
def ids() -> tuple[uuid.UUID, uuid.UUID]:
    return uuid.uuid4(), uuid.uuid4()


async def _house(db: AsyncSession, ids: tuple[uuid.UUID, uuid.UUID], name: str) -> Property:
    prop = Property(
        id=uuid.uuid4(), organization_id=ids[0], user_id=ids[1], name=name, address=f"1 {name} Street",
    )
    db.add(prop)
    await db.flush()
    return prop


async def _tenant(
    db: AsyncSession, ids: tuple[uuid.UUID, uuid.UUID],
    *leases: tuple[D, D, Property, int],
) -> tuple[Applicant, list[SignedLease]]:
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=ids[0], user_id=ids[1], stage="lease_signed", legal_name="Sam Rivera",
    )
    db.add(applicant)
    await db.flush()
    rows = [
        SignedLease(
            id=uuid.uuid4(), user_id=ids[1], organization_id=ids[0], applicant_id=applicant.id,
            property_id=house.id, kind="imported", status="active", starts_on=starts, ends_on=ends,
            created_at=_CREATED + _dt.timedelta(days=offset),
        )
        for starts, ends, house, offset in leases
    ]
    db.add_all(rows)
    await db.flush()
    return applicant, rows


async def _everywhere(
    db: AsyncSession, ids, applicant: Applicant, on: D, placed: uuid.UUID | None = None,
):
    property_id = placed or await resolve_property_id_for_applicant(db, applicant, ids[0], on)
    address, address_lease = await resolve_property_address(
        db, applicant_id=applicant.id, organization_id=ids[0], user_id=ids[1], on=on,
        property_id=placed,
    )
    period_lease, _, _ = await resolve_lease_and_period(
        db, user_id=ids[1], organization_id=ids[0], applicant_id=applicant.id, txn_date=on,
        property_id=placed,
    )
    return property_id, address, address_lease, period_lease


async def test_back_rent_in_the_old_lease_gets_a_receipt_for_the_old_house(db: AsyncSession, ids) -> None:
    old, new = await _house(db, ids, "Old"), await _house(db, ids, "New")
    applicant, (old_lease, new_lease) = await _tenant(
        db, ids, (D(2024, 1, 1), D(2024, 12, 31), old, 0), (D(2025, 1, 1), D(2025, 12, 31), new, 10),
    )

    assert await _everywhere(db, ids, applicant, D(2024, 6, 1)) == (old.id, old.address, old_lease.id, old_lease.id)
    assert await _everywhere(db, ids, applicant, D(2025, 6, 1)) == (new.id, new.address, new_lease.id, new_lease.id)


async def test_overlapping_terms_resolve_to_the_same_lease_everywhere(db: AsyncSession, ids) -> None:
    """Created order is the opposite of start order; the later start wins in all three places."""
    first, second = await _house(db, ids, "First"), await _house(db, ids, "Second")
    applicant, (_, later) = await _tenant(
        db, ids, (D(2025, 1, 1), D(2025, 8, 31), first, 10), (D(2025, 6, 1), D(2026, 5, 31), second, 0),
    )

    assert await _everywhere(db, ids, applicant, D(2025, 7, 1)) == (
        second.id, second.address, later.id, later.id,
    )


async def test_a_payment_placed_under_the_earlier_house_gets_that_houses_receipt(db: AsyncSession, ids) -> None:
    """Overlapping houses: the later start wins by default, but a host's pick wins on the receipt."""
    first, second = await _house(db, ids, "First"), await _house(db, ids, "Second")
    applicant, (earlier, _) = await _tenant(
        db, ids, (D(2025, 1, 1), D(2025, 8, 31), first, 0), (D(2025, 6, 1), D(2026, 5, 31), second, 10),
    )

    assert await _everywhere(db, ids, applicant, D(2025, 7, 1), placed=first.id) == (
        first.id, first.address, earlier.id, earlier.id,
    )


async def test_a_placed_house_with_no_lease_gets_no_lease_not_another_houses(db: AsyncSession, ids) -> None:
    """The tenant's lease at a different house must not stand in: the receipt keeps no lease, so a send is refused."""
    house, other = await _house(db, ids, "House"), await _house(db, ids, "Other")
    applicant, _ = await _tenant(db, ids, (D(2025, 1, 1), D(2025, 12, 31), house, 0))

    assert await _everywhere(db, ids, applicant, D(2025, 7, 1), placed=other.id) == (
        other.id, ADDRESS_FALLBACK, None, None,
    )
