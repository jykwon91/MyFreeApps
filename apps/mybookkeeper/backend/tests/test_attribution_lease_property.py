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
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tenancy_window_constants import POST_END_GRACE_DAYS, PRE_START_GRACE_DAYS
from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.properties.property import Property
from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.models.transactions.transaction import Transaction
from app.repositories.transactions import payer_alias_repo
from app.services.leases.listing_resolution import resolve_property_id_for_applicant
from app.services.transactions.attribution_service import (
    attribute_manually,
    confirm_review,
    maybe_attribute_payment,
)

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
    *leases: tuple[D | None, D | None, uuid.UUID | None, int] | tuple[D | None, D | None, uuid.UUID | None, int, str],
    ended_at: _dt.datetime | None = None,
) -> Applicant:
    """Leases are (starts_on, ends_on, property_id, created day offset[, status])."""
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org, user_id=user, stage="lease_signed", legal_name="Sam Rivera",
        tenant_ended_at=ended_at,
    )
    db.add(applicant)
    await db.flush()
    for starts_on, ends_on, property_id, offset, *status in leases:
        db.add(SignedLease(
            user_id=user, organization_id=org, applicant_id=applicant.id, property_id=property_id,
            kind="imported", status=status[0] if status else "active", starts_on=starts_on, ends_on=ends_on,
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


async def test_a_date_before_every_lease_falls_to_the_earliest_lease(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 6, 30), old, 10), (D(2025, 7, 1), D(2025, 12, 31), new, 0),
    )

    assert await _resolve(db, tenant, ids[0], D(2023, 1, 1)) == old


async def test_creation_order_never_beats_start_order(db: AsyncSession, ids) -> None:
    """The old lease is entered last (imported after setup), yet it still holds its own dates."""
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 12, 31), new, 0), (D(2023, 1, 1), D(2023, 12, 31), old, 10),
    )

    assert await _resolve(db, tenant, ids[0], D(2023, 6, 1)) == old
    assert await _resolve(db, tenant, ids[0], D(2025, 6, 1)) == new
    assert await _resolve(db, tenant, ids[0], D(2024, 6, 1)) == old


async def test_an_unsigned_lease_never_outranks_a_signed_one(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids,
        (D(2024, 1, 1), D(2024, 12, 31), old, 0),
        (D(2025, 1, 1), D(2025, 12, 31), new, 10, "draft"),
    )

    assert await _resolve(db, tenant, ids[0], D(2025, 6, 1)) == old


async def test_older_leases_beyond_the_five_newest_are_still_considered(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    leases = [(D(2025 + n, 1, 1), D(2025 + n, 12, 31), new, n + 1) for n in range(6)]
    tenant = await _tenant_with_leases(db, *ids, (D(2024, 1, 1), D(2024, 12, 31), old, 0), *leases)

    assert await _resolve(db, tenant, ids[0], D(2024, 6, 1)) == old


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


async def _review_rows(db: AsyncSession, txn: Transaction) -> list[RentAttributionReviewQueue]:
    result = await db.execute(
        select(RentAttributionReviewQueue).where(RentAttributionReviewQueue.transaction_id == txn.id)
    )
    return list(result.scalars().all())


async def _auto_attribute(db: AsyncSession, ids, txn: Transaction) -> None:
    with patch(RECEIPT, new_callable=AsyncMock):
        await maybe_attribute_payment(
            db, txn=txn, payer_name="Sam Rivera", organization_id=ids[0], user_id=ids[1],
            payer_confirmed_by_bank=True,
        )


async def test_two_houses_holding_the_date_go_to_the_review_queue(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 8, 31), old, 0), (D(2025, 6, 1), D(2026, 5, 31), new, 10),
    )
    txn = await _income(db, *ids, D(2025, 7, 1))

    await _auto_attribute(db, ids, txn)

    assert txn.applicant_id is None
    rows = await _review_rows(db, txn)
    assert [(r.proposed_applicant_id, r.confidence) for r in rows] == [(tenant.id, "fuzzy")]


async def test_a_manual_link_on_overlapping_houses_keeps_the_later_start(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 8, 31), old, 10), (D(2025, 6, 1), D(2026, 5, 31), new, 0),
    )
    txn = await _income(db, *ids, D(2025, 7, 1))

    with patch("app.services.transactions.attribution_service.unit_of_work", _fake_uow(db)), \
            patch(RECEIPT, new_callable=AsyncMock):
        await attribute_manually(
            transaction_id=txn.id, applicant_id=tenant.id, organization_id=ids[0], user_id=ids[1],
        )

    assert txn.property_id == new


async def test_overlapping_terms_at_one_house_attribute_normally(db: AsyncSession, ids) -> None:
    old, _ = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 8, 31), old, 0), (D(2025, 6, 1), D(2026, 5, 31), old, 10),
    )
    txn = await _income(db, *ids, D(2025, 7, 1))

    await _auto_attribute(db, ids, txn)

    assert (txn.applicant_id, txn.property_id) == (tenant.id, old)


async def test_manual_link_still_works_for_a_former_tenant(db: AsyncSession, ids) -> None:
    old, _ = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2024, 1, 1), D(2024, 12, 31), old, 0),
        ended_at=_dt.datetime(2025, 1, 15, tzinfo=_dt.timezone.utc),
    )
    txn = await _income(db, *ids, D(2024, 6, 1))

    with patch("app.services.transactions.attribution_service.unit_of_work", _fake_uow(db)), \
            patch(RECEIPT, new_callable=AsyncMock):
        await attribute_manually(
            transaction_id=txn.id, applicant_id=tenant.id, organization_id=ids[0], user_id=ids[1],
        )

    assert (txn.applicant_id, txn.property_id) == (tenant.id, old)


async def test_a_draft_lease_at_a_second_house_does_not_queue_the_payment(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 12, 31), old, 0), (D(2025, 6, 1), D(2026, 5, 31), new, 10, "draft"),
    )
    txn = await _income(db, *ids, D(2025, 7, 1))

    await _auto_attribute(db, ids, txn)

    assert (txn.applicant_id, txn.property_id) == (tenant.id, old)


async def test_the_alias_path_also_queues_two_houses(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 8, 31), old, 0), (D(2025, 6, 1), D(2026, 5, 31), new, 10),
    )
    await payer_alias_repo.upsert(
        db, user_id=ids[1], organization_id=ids[0], payer_name="Pat Relative",
        applicant_id=tenant.id, source="confirm",
    )
    txn = await _income(db, *ids, D(2025, 7, 1))

    with patch(RECEIPT, new_callable=AsyncMock):
        await maybe_attribute_payment(
            db, txn=txn, payer_name="Pat Relative", organization_id=ids[0], user_id=ids[1],
            payer_confirmed_by_bank=True,
        )

    assert txn.applicant_id is None
    assert [(r.proposed_applicant_id, r.confidence) for r in await _review_rows(db, txn)] == [(tenant.id, "fuzzy")]


async def test_a_payment_the_host_placed_is_not_queued(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 8, 31), old, 0), (D(2025, 6, 1), D(2026, 5, 31), new, 10),
    )
    txn = await _income(db, *ids, D(2025, 7, 1))
    txn.property_id = old
    await db.flush()

    await _auto_attribute(db, ids, txn)

    assert (txn.applicant_id, txn.property_id) == (tenant.id, old)


async def test_an_early_move_out_stops_holding_dates_at_the_day_it_was_ended(db: AsyncSession, ids) -> None:
    """Terminating a lease keeps its ``ends_on``; ``ended_at`` is when the tenant left."""
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 12, 31), old, 0, "terminated"), (D(2025, 6, 1), D(2026, 5, 31), new, 10),
    )
    lease = (await db.execute(
        select(SignedLease).where(SignedLease.applicant_id == tenant.id, SignedLease.status == "terminated")
    )).scalar_one()
    lease.ended_at = _dt.datetime(2025, 6, 1, tzinfo=_dt.timezone.utc)
    await db.flush()
    txn = await _income(db, *ids, D(2025, 9, 1))

    await _auto_attribute(db, ids, txn)

    assert (txn.applicant_id, txn.property_id) == (tenant.id, new)


async def test_a_host_picks_the_earlier_house_and_confirm_files_it_there(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 8, 31), old, 0), (D(2025, 6, 1), D(2026, 5, 31), new, 10),
    )
    txn = await _income(db, *ids, D(2025, 7, 1))
    review = RentAttributionReviewQueue(
        id=uuid.uuid4(), organization_id=ids[0], user_id=ids[1], transaction_id=txn.id,
        proposed_applicant_id=tenant.id, confidence="fuzzy", status="pending",
    )
    db.add(review)
    await db.flush()

    with patch("app.services.transactions.attribution_service.unit_of_work", _fake_uow(db)), \
            patch(RECEIPT, new_callable=AsyncMock):
        await confirm_review(
            review_id=review.id, organization_id=ids[0], user_id=ids[1],
            applicant_id=tenant.id, property_id=old,
        )

    assert (txn.applicant_id, txn.property_id) == (tenant.id, old)


async def test_confirm_refuses_a_house_the_tenant_does_not_hold_on_that_date(db: AsyncSession, ids) -> None:
    old, new = await _two_houses(db, ids)
    elsewhere = await _property(db, *ids, "Elsewhere")
    tenant = await _tenant_with_leases(
        db, *ids, (D(2025, 1, 1), D(2025, 8, 31), old, 0), (D(2025, 6, 1), D(2026, 5, 31), new, 10),
    )
    txn = await _income(db, *ids, D(2025, 7, 1))
    review = RentAttributionReviewQueue(
        id=uuid.uuid4(), organization_id=ids[0], user_id=ids[1], transaction_id=txn.id,
        proposed_applicant_id=tenant.id, confidence="fuzzy", status="pending",
    )
    db.add(review)
    await db.flush()

    with patch("app.services.transactions.attribution_service.unit_of_work", _fake_uow(db)), \
            patch(RECEIPT, new_callable=AsyncMock), pytest.raises(ValueError, match="does not hold a lease"):
        await confirm_review(
            review_id=review.id, organization_id=ids[0], user_id=ids[1],
            applicant_id=tenant.id, property_id=elsewhere,
        )

    assert txn.applicant_id is None
