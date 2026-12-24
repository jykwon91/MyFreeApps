"""The review queue offers the houses to choose between when a tenant has leases at two on the date."""
import datetime as _dt
import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.repositories.transactions import attribution_repo
from app.services.transactions.attribution_review_items import to_review_items

D = _dt.date
PAID = D(2025, 7, 1)


@pytest.fixture
def ids() -> tuple[uuid.UUID, uuid.UUID]:
    return uuid.uuid4(), uuid.uuid4()


async def _queued(db: AsyncSession, ids, leases: list[tuple[str, D, D, str]], *, placed: bool = False):
    """Queue a payment for a tenant with leases given as (house name, starts, ends, status)."""
    org, user = ids
    applicant = Applicant(id=uuid.uuid4(), organization_id=org, user_id=user, stage="lease_signed", legal_name="Sam")
    houses = {name: Property(id=uuid.uuid4(), organization_id=org, user_id=user, name=name) for name, *_ in leases}
    db.add_all([applicant, *houses.values()])
    await db.flush()
    db.add_all(
        SignedLease(
            user_id=user, organization_id=org, applicant_id=applicant.id, property_id=houses[name].id,
            kind="imported", status=status, starts_on=starts, ends_on=ends,
        )
        for name, starts, ends, status in leases
    )
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org, user_id=user, transaction_date=PAID, tax_year=2025,
        amount="1500.00", transaction_type="income", category="uncategorized", status="approved",
        is_manual=False, property_id=houses[leases[0][0]].id if placed else None,
    )
    db.add(txn)
    await db.flush()
    await attribution_repo.create(
        db, user_id=user, organization_id=org, transaction_id=txn.id,
        proposed_applicant_id=applicant.id, confidence="fuzzy",
    )
    rows = await attribution_repo.list_pending(db, org)
    return await to_review_items(db, rows, org), houses


async def test_two_houses_holding_the_date_are_offered_by_name(db: AsyncSession, ids) -> None:
    [item], houses = await _queued(db, ids, [
        ("Zeta", D(2025, 1, 1), D(2025, 8, 31), "active"), ("Alpha", D(2025, 6, 1), D(2026, 5, 31), "active"),
    ])

    assert [(h.id, h.name) for h in item.house_choices] == [
        (houses["Alpha"].id, "Alpha"), (houses["Zeta"].id, "Zeta"),
    ]


async def test_one_house_offers_no_choice(db: AsyncSession, ids) -> None:
    [item], _ = await _queued(db, ids, [("Only", D(2025, 1, 1), D(2025, 12, 31), "active")])

    assert item.house_choices == []


async def test_a_draft_lease_at_a_second_house_offers_no_choice(db: AsyncSession, ids) -> None:
    [item], _ = await _queued(db, ids, [
        ("One", D(2025, 1, 1), D(2025, 12, 31), "active"), ("Two", D(2025, 6, 1), D(2026, 5, 31), "draft"),
    ])

    assert item.house_choices == []


async def test_a_payment_already_placed_offers_no_choice(db: AsyncSession, ids) -> None:
    [item], _ = await _queued(db, ids, [
        ("One", D(2025, 1, 1), D(2025, 12, 31), "active"), ("Two", D(2025, 6, 1), D(2026, 5, 31), "active"),
    ], placed=True)

    assert item.house_choices == []
