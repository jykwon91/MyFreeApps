"""Rent is filed under the house the tenant rented on the payment's date.

A tenant who moved between houses has one lease per house. Back-rent dated
inside the old lease must land on the old house, not the newest lease's.
Dates are fixed; the grace windows come from ``tenancy_window_constants``.
"""
import datetime as _dt
import uuid
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.properties.property import Property
from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.models.transactions.transaction import Transaction
from app.services.leases.listing_resolution import resolve_property_id_for_applicant
from app.services.transactions.attribution_service import attribute_manually, confirm_review
from app.core.tenancy_window_constants import POST_END_GRACE_DAYS, PRE_START_GRACE_DAYS

D = _dt.date
_CREATED = _dt.datetime(2025, 1, 1, tzinfo=_dt.timezone.utc)
RECEIPT = "app.services.transactions.attribution_service.receipt_service.create_pending_receipt_in_session"


async def _property(db: AsyncSession, org: uuid.UUID, user: uuid.UUID, name: str) -> uuid.UUID:
    prop = Property(id=uuid.uuid4(), organization_id=org, user_id=user, name=name)
    db.add(prop)
    await db.flush()
    return prop.id


async def _tenant_with_leases(
    db: AsyncSession, org: uuid.UUID, user: uuid.UUID,
    *leases: tuple[D | None, D | None, uuid.UUID | None, int],
) -> Applicant:
    """Leases are (starts_on, ends_on, property_id, created day offset)."""
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org, user_id=user, stage="lease_signed", legal_name="Sam Rivera",
    )
    db.add(applicant)
    await db.flush()
    for starts_on, ends_on, property_id, offset in leases:
        db.add(SignedLease(
            user_id=user, organization_id=org, applicant_id=applicant.id, property_id=property_id,
            kind="imported", status="active", starts_on=starts_on, ends_on=ends_on,
            created_at=_CREATED + _dt.timedelta(days=offset),
        ))
    await db.flush()
    return applicant


@pytest.fixture
def ids() -> tuple[uuid.UUID, uuid.UUID]:
    return uuid.uuid4(), uuid.uuid4()


async def _two_houses(db: AsyncSession, ids: tuple[uuid.UUID, uuid.UUID]) -> tuple[uuid.UUID, uuid.UUID]:
    return await _property(db, *ids, "Old house"), await _property(db, *ids, "New house")


async def _resolve(db: AsyncSession, applicant: Applicant, org: uuid.UUID, on: D) -> uuid.UUID | None:
    return await resolve_property_id_for_applicant(db, applicant, org, on)


async def test_back_rent_in_the_old_lease_goes_to_the_old_house(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2024, 1, 1), D(2024, 12, 31), old, 0), (D(2025, 1, 1), D(2025, 12, 31), new, 10),
    )

    assert await _resolve(db, tenant, ids[0], D(2024, 6, 1)) == old
    assert await _resolve(db, tenant, ids[0], D(2025, 6, 1)) == new


async def test_a_date_both_leases_reach_only_by_grace_goes_to_the_later_start(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2024, 1, 1), D(2024, 10, 31), old, 0), (D(2025, 1, 1), D(2025, 12, 31), new, 10),
    )
    in_both_graces = D(2024, 12, 5)
    assert in_both_graces <= D(2024, 10, 31) + _dt.timedelta(days=POST_END_GRACE_DAYS)
    assert in_both_graces >= D(2025, 1, 1) - _dt.timedelta(days=PRE_START_GRACE_DAYS)

    assert await _resolve(db, tenant, ids[0], in_both_graces) == new
    assert await _resolve(db, tenant, ids[0], D(2024, 10, 31)) == old


async def test_a_deposit_before_the_lease_starts_goes_to_that_lease(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(db, *ids, (D(2025, 3, 1), D(2025, 12, 31), new, 0))
    deposit_day = D(2025, 3, 1) - _dt.timedelta(days=PRE_START_GRACE_DAYS)

    assert await _resolve(db, tenant, ids[0], deposit_day) == new


async def test_a_gap_between_leases_falls_to_the_nearest_lease_before_the_date(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2024, 1, 1), D(2024, 3, 31), old, 0), (D(2025, 6, 1), D(2025, 12, 31), new, 10),
    )
    past_grace = D(2024, 3, 31) + _dt.timedelta(days=POST_END_GRACE_DAYS + 1)
    assert D(2025, 6, 1) - _dt.timedelta(days=PRE_START_GRACE_DAYS) > past_grace

    assert await _resolve(db, tenant, ids[0], past_grace) == old


async def test_a_date_before_every_lease_falls_to_the_newest_lease(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 6, 30), old, 0), (D(2025, 7, 1), D(2025, 12, 31), new, 10),
    )

    assert await _resolve(db, tenant, ids[0], D(2023, 1, 1)) == new


async def test_an_open_ended_lease_holds_every_date_after_it_started(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2024, 1, 1), D(2024, 12, 31), old, 0), (D(2025, 1, 1), None, new, 10),
    )

    assert await _resolve(db, tenant, ids[0], D(2027, 1, 1)) == new
    assert await _resolve(db, tenant, ids[0], D(2024, 5, 1)) == old


async def test_overlapping_terms_pick_the_later_start(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 12, 31), old, 10), (D(2025, 6, 1), D(2026, 5, 31), new, 0),
    )

    assert await _resolve(db, tenant, ids[0], D(2025, 7, 1)) == new


async def test_a_lease_with_no_house_defers_to_the_next_best_lease(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2024, 1, 1), D(2024, 12, 31), old, 0), (D(2025, 1, 1), D(2025, 12, 31), None, 10),
    )

    assert await _resolve(db, tenant, ids[0], D(2025, 6, 1)) == old


async def test_leases_with_no_start_date_are_still_resolved(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (None, D(2024, 12, 31), old, 0), (D(2025, 1, 1), None, new, 10),
    )

    assert await _resolve(db, tenant, ids[0], D(2024, 6, 1)) == old
    assert await _resolve(db, tenant, ids[0], D(2025, 6, 1)) == new


def _fake_uow(session: AsyncSession):
    @asynccontextmanager
    async def uow():
        yield session
    return uow


async def _income(db: AsyncSession, org: uuid.UUID, user: uuid.UUID, on: D) -> Transaction:
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org, user_id=user, transaction_date=on, tax_year=on.year,
        amount="1500.00", transaction_type="income", category="uncategorized", status="approved",
        is_manual=False,
    )
    db.add(txn)
    await db.flush()
    return txn


async def test_manual_link_files_back_rent_under_the_house_of_its_date(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2024, 1, 1), D(2024, 12, 31), old, 0), (D(2025, 1, 1), D(2025, 12, 31), new, 10),
    )
    txn = await _income(db, *ids, D(2024, 6, 1))

    with patch("app.services.transactions.attribution_service.unit_of_work", _fake_uow(db)), \
            patch(RECEIPT, new_callable=AsyncMock):
        await attribute_manually(
            transaction_id=txn.id, applicant_id=tenant.id, organization_id=ids[0], user_id=ids[1],
        )

    assert txn.property_id == old


@pytest.mark.parametrize("stage", ["lead", "approved", "declined"])
async def test_manual_link_refuses_an_applicant_who_is_not_a_tenant(db: AsyncSession, ids, stage: str) -> None:
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=ids[0], user_id=ids[1], stage=stage, legal_name="Not Tenant",
    )
    db.add(applicant)
    txn = await _income(db, *ids, D(2025, 5, 1))
    await db.flush()

    with patch("app.services.transactions.attribution_service.unit_of_work", _fake_uow(db)), \
            patch(RECEIPT, new_callable=AsyncMock), pytest.raises(ValueError, match="not a tenant"):
        await attribute_manually(
            transaction_id=txn.id, applicant_id=applicant.id, organization_id=ids[0], user_id=ids[1],
        )

    assert txn.applicant_id is None


async def test_confirm_refuses_a_proposed_applicant_who_is_not_a_tenant(db: AsyncSession, ids) -> None:
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=ids[0], user_id=ids[1], stage="lead", legal_name="Not Tenant",
    )
    db.add(applicant)
    txn = await _income(db, *ids, D(2025, 5, 1))
    review = RentAttributionReviewQueue(
        id=uuid.uuid4(), organization_id=ids[0], user_id=ids[1], transaction_id=txn.id,
        proposed_applicant_id=applicant.id, confidence="fuzzy", status="pending",
    )
    db.add(review)
    await db.flush()

    with patch("app.services.transactions.attribution_service.unit_of_work", _fake_uow(db)), \
            patch(RECEIPT, new_callable=AsyncMock), pytest.raises(ValueError, match="not a tenant"):
        await confirm_review(review_id=review.id, organization_id=ids[0], user_id=ids[1])

    assert txn.applicant_id is None
