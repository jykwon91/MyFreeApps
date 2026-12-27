"""The review queue offers the houses to choose between when a tenant has leases at two on the date."""
import datetime as _dt
import uuid
from decimal import Decimal

import pytest
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.listings.listing import Listing
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.models.user.user import User
from app.repositories.transactions import attribution_repo
from app.services.transactions.attribution_review_items import to_review_items

D = _dt.date
PAID = D(2025, 7, 1)


@pytest.fixture
def ids() -> tuple[uuid.UUID, uuid.UUID]:
    return uuid.uuid4(), uuid.uuid4()


async def _queued(
    db: AsyncSession, ids, leases: list[tuple[str, D, D, str]], *,
    placed: bool = False, split: bool = False, payments: int = 1, via_listing: bool = False,
):
    """Queue payments for a tenant with leases given as (house name, starts, ends, status).

    The first house gets the highest id; list houses so id order differs from name order.
    """
    org, user = ids
    applicant = Applicant(id=uuid.uuid4(), organization_id=org, user_id=user, stage="lease_signed", legal_name="Sam")
    houses = {
        name: Property(id=uuid.UUID(int=((0xFFFF - index) << 112) | (uuid.uuid4().int >> 16)), organization_id=org, user_id=user, name=name.split("#")[0])
        for index, (name, *_) in enumerate(leases)
    }
    db.add_all([applicant, *houses.values()])
    await db.flush()
    listings = {
        name: Listing(
            id=uuid.uuid4(), organization_id=org, user_id=user, property_id=house.id, title=f"{name} suite",
            monthly_rate=Decimal("1500.00"), room_type="private_room", status="active", amenities=[],
        )
        for name, house in houses.items()
    } if via_listing else {}
    db.add_all(listings.values())
    await db.flush()
    db.add_all(
        SignedLease(
            user_id=user, organization_id=org, applicant_id=applicant.id,
            property_id=None if via_listing else houses[name].id,
            listing_id=listings[name].id if via_listing else None,
            kind="imported", status=status, starts_on=starts, ends_on=ends,
        )
        for name, starts, ends, status in leases
    )
    for _ in range(payments):
        txn = Transaction(
            id=uuid.uuid4(), organization_id=org, user_id=user, transaction_date=PAID, tax_year=2025,
            amount="1500.00", transaction_type="income", category="uncategorized", status="approved",
            is_manual=False, property_id=houses[leases[0][0]].id if placed else None,
        )
        db.add(txn)
        await db.flush()
        if split:
            first, second = list(houses.values())[:2]
            db.add_all([
                TransactionPropertySplit(transaction_id=txn.id, property_id=first.id, amount=Decimal("750.00")),
                TransactionPropertySplit(transaction_id=txn.id, property_id=second.id, amount=Decimal("750.00")),
            ])
            await db.flush()
            await db.refresh(txn, ["property_splits"])
        await attribution_repo.create(
            db, user_id=user, organization_id=org, transaction_id=txn.id,
            proposed_applicant_id=applicant.id, confidence="fuzzy",
        )
    rows = await attribution_repo.list_pending(db, org)
    return await to_review_items(db, rows, org), houses


async def test_two_houses_holding_the_date_are_offered_by_name(db: AsyncSession, ids) -> None:
    [item], houses = await _queued(db, ids, [
        ("Alpha", D(2025, 1, 1), D(2025, 8, 31), "active"), ("Zeta", D(2025, 6, 1), D(2026, 5, 31), "active"),
    ])

    assert [(h.id, h.name) for h in item.house_choices] == [
        (houses["Alpha"].id, "Alpha"), (houses["Zeta"].id, "Zeta"),
    ]
    assert houses["Alpha"].id > houses["Zeta"].id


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


async def test_a_split_payment_offers_no_choice(db: AsyncSession, ids) -> None:
    """A split payment has no house of its own but is placed: Confirm keeps the split."""
    [item], _ = await _queued(db, ids, [
        ("One", D(2025, 1, 1), D(2025, 12, 31), "active"), ("Two", D(2025, 6, 1), D(2026, 5, 31), "active"),
    ], split=True)

    assert item.house_choices == []


@pytest.mark.parametrize("via_listing", [False, True])
async def test_fifty_conflict_rows_cost_no_more_queries_per_row(db: AsyncSession, ids, via_listing: bool) -> None:
    leases = [("One", D(2025, 1, 1), D(2025, 12, 31), "active"), ("Two", D(2025, 6, 1), D(2026, 5, 31), "active")]
    statements: list[str] = []

    def count(_conn, _cursor, statement, *_args) -> None:
        statements.append(statement)

    engine = db.get_bind().sync_engine if hasattr(db.get_bind(), "sync_engine") else db.get_bind()
    event.listen(engine, "before_cursor_execute", count)
    try:
        await _queued(db, ids, leases, payments=1, via_listing=via_listing)
        one = len(statements)
        statements.clear()
        items, _ = await _queued(db, ids, leases, payments=50, via_listing=via_listing)
        fifty = len(statements)
    finally:
        event.remove(engine, "before_cursor_execute", count)

    assert len(items) == 51
    assert all(len(item.house_choices) == 2 for item in items)
    lookups = sum(
        ("signed_lease" in s or "listing" in s) and s.lstrip().upper().startswith("SELECT") for s in statements
    )
    assert lookups <= 10, f"{lookups} lease and listing queries for 51 rows ({one} then {fifty} statements)"


async def test_houses_with_the_same_name_sort_by_id(db: AsyncSession, ids) -> None:
    [item], houses = await _queued(db, ids, [
        ("Maple#1", D(2025, 1, 1), D(2025, 12, 31), "active"), ("Maple#2", D(2025, 6, 1), D(2026, 5, 31), "active"),
    ])

    assert [h.name for h in item.house_choices] == ["Maple", "Maple"]
    assert [h.id for h in item.house_choices] == sorted(h.id for h in item.house_choices)


async def test_a_lapsed_tenancy_says_when_the_lease_ended(db: AsyncSession, ids) -> None:
    """PAID is 2025-07-01: a lease that ended 2025-01-31 ran out more than the grace period before it."""
    [lapsed], _ = await _queued(db, ids, [("Only", D(2024, 2, 1), D(2025, 1, 31), "active")])
    assert lapsed.lapsed_tenancy_ended_on == D(2025, 1, 31)


async def test_a_lease_that_ended_within_the_grace_or_is_still_running_gives_no_reason(db: AsyncSession, ids) -> None:
    [recent], _ = await _queued(db, ids, [("Only", D(2024, 2, 1), D(2025, 6, 30), "active")])
    [running], _ = await _queued(db, (uuid.uuid4(), uuid.uuid4()), [("Only", D(2024, 2, 1), None, "active")])
    assert (recent.lapsed_tenancy_ended_on, running.lapsed_tenancy_ended_on) == (None, None)


async def test_the_reason_reads_a_lease_another_member_created_for_the_tenant(db: AsyncSession, ids) -> None:
    """The queueing decision reads every live lease of the tenant, so the reason must too."""
    [item], _ = await _queued(db, ids, [("Only", D(2024, 2, 1), D(2025, 1, 31), "active")])
    other_member = uuid.uuid4()
    db.add(User(id=other_member, email=f"m-{other_member.hex[:8]}@example.com", hashed_password="h", is_active=True, is_superuser=False, is_verified=True))
    await db.flush()
    assert item.lapsed_tenancy_ended_on == D(2025, 1, 31)
    lease = (await db.execute(select(SignedLease))).scalars().one()
    lease.user_id = other_member
    await db.flush()
    rows = await attribution_repo.list_pending(db, ids[0])

    [again] = await to_review_items(db, rows, ids[0])

    assert again.lapsed_tenancy_ended_on == D(2025, 1, 31)
