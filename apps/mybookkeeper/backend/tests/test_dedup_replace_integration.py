"""A dedup ``replace`` through ``resolve_and_link`` with a database.

The new row is saved with its own copy of the old row's shares, the old row is
soft-deleted with its shares untouched, and the totals count the payment once.
"""
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.property_split_constants import SPLIT_DROPPED_FOR_REVIEW
from app.models.organization.organization import Organization
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.models.user.user import User
from app.repositories.transactions import transaction_list_repo
from app.services.extraction.dedup_resolution_service import resolve_and_link
from app.services.extraction.dedup_service import DedupDecision

FILED_AT = datetime(2026, 5, 1, tzinfo=timezone.utc)


@pytest_asyncio.fixture()
async def owner(db: AsyncSession) -> User:
    user = User(
        id=uuid.uuid4(), email=f"replace-{uuid.uuid4().hex[:8]}@example.com", hashed_password="x",
        is_active=True, is_superuser=False, is_verified=True,
    )
    db.add(user)
    await db.commit()
    return user


@pytest_asyncio.fixture()
async def org(db: AsyncSession, owner: User) -> Organization:
    org = Organization(id=uuid.uuid4(), name="Replace Org", created_by=owner.id)
    db.add(org)
    await db.commit()
    return org


@pytest_asyncio.fixture()
async def houses(db: AsyncSession, org: Organization, owner: User) -> list[Property]:
    props = [
        Property(id=uuid.uuid4(), organization_id=org.id, user_id=owner.id, name=name, address=name)
        for name in ("6732 Peerless", "6734 Peerless")
    ]
    db.add_all(props)
    await db.commit()
    return props


def _txn(org: Organization, owner: User, **fields: object) -> Transaction:
    values: dict[str, object] = {
        "id": uuid.uuid4(), "organization_id": org.id, "user_id": owner.id, "vendor": "Home Depot",
        "transaction_date": date(2025, 6, 15), "tax_year": 2025, "amount": Decimal("100.00"),
        "transaction_type": "expense", "category": "maintenance", "status": "approved",
        "tax_relevant": True, "schedule_e_line": "line_7_cleaning_maintenance",
    }
    values.update(fields)
    return Transaction(**values)


async def _old_split_row(
    db: AsyncSession, org: Organization, owner: User, houses: list[Property], **fields: object,
) -> Transaction:
    old = _txn(org, owner, **fields)
    old.property_splits = [
        TransactionPropertySplit(property_id=houses[0].id, amount=Decimal("60.00")),
        TransactionPropertySplit(property_id=houses[1].id, amount=Decimal("40.00")),
    ]
    db.add(old)
    await db.commit()
    return old


async def _replace(db: AsyncSession, old: Transaction, new: Transaction) -> Transaction:
    saved = await resolve_and_link(
        db, DedupDecision(action="replace", existing_transaction=old, reason="better source"), new, uuid.uuid4(),
    )
    assert saved is not None
    await db.commit()
    return saved


async def _shares_in_db(db: AsyncSession, txn_id: uuid.UUID) -> dict[uuid.UUID | None, Decimal]:
    result = await db.execute(
        select(TransactionPropertySplit).where(TransactionPropertySplit.transaction_id == txn_id),
    )
    return {share.property_id: share.amount for share in result.scalars()}


class TestReplaceSavesTheSplit:
    @pytest.mark.asyncio
    async def test_the_new_row_is_saved_with_copied_shares_and_the_old_rows_are_untouched(
        self, db: AsyncSession, org: Organization, owner: User, houses: list[Property],
    ) -> None:
        old = await _old_split_row(db, org, owner, houses, filed_by_person_at=FILED_AT)
        old_share_ids = {share.id for share in old.property_splits}
        new = _txn(org, owner, category="uncategorized", tax_relevant=False, schedule_e_line=None)

        saved = await _replace(db, old, new)

        assert saved.property_id is None
        assert saved.filed_by_person_at == FILED_AT
        new_shares = await _shares_in_db(db, saved.id)
        assert new_shares == {houses[0].id: Decimal("60.00"), houses[1].id: Decimal("40.00")}
        result = await db.execute(
            select(TransactionPropertySplit.id).where(TransactionPropertySplit.transaction_id == saved.id),
        )
        assert old_share_ids.isdisjoint(set(result.scalars()))
        assert old.deleted_at is not None
        assert await _shares_in_db(db, old.id) == {houses[0].id: Decimal("60.00"), houses[1].id: Decimal("40.00")}

    @pytest.mark.asyncio
    async def test_a_rule_split_is_copied_but_not_marked_as_the_persons(
        self, db: AsyncSession, org: Organization, owner: User, houses: list[Property],
    ) -> None:
        old = await _old_split_row(db, org, owner, houses)

        saved = await _replace(db, old, _txn(org, owner, property_id=houses[0].id))

        assert saved.property_id is None
        assert saved.filed_by_person_at is None
        assert await _shares_in_db(db, saved.id) == {houses[0].id: Decimal("60.00"), houses[1].id: Decimal("40.00")}


class TestSplitThatCannotFollowTheNewAmount:
    @pytest.mark.asyncio
    async def test_the_saved_row_has_no_shares_and_waits_for_review(
        self, db: AsyncSession, org: Organization, owner: User, houses: list[Property],
    ) -> None:
        old = await _old_split_row(db, org, owner, houses, filed_by_person_at=FILED_AT)
        new = _txn(org, owner, amount=Decimal("0.01"))

        saved = await _replace(db, old, new)

        row = (await db.execute(select(Transaction).where(Transaction.id == saved.id))).scalar_one()
        assert row.property_id is None
        assert await _shares_in_db(db, saved.id) == {}
        assert row.status == "needs_review"
        assert row.review_fields == ["property"]
        assert row.review_reason == SPLIT_DROPPED_FOR_REVIEW
        # The old row still holds the person's split: nothing was lost from it.
        assert old.deleted_at is not None
        assert await _shares_in_db(db, old.id) == {houses[0].id: Decimal("60.00"), houses[1].id: Decimal("40.00")}

    @pytest.mark.asyncio
    async def test_an_existing_review_reason_is_kept(
        self, db: AsyncSession, org: Organization, owner: User, houses: list[Property],
    ) -> None:
        old = await _old_split_row(db, org, owner, houses)
        new = _txn(org, owner, amount=Decimal("0.01"), review_reason="Total is hard to read")

        saved = await _replace(db, old, new)

        row = (await db.execute(select(Transaction).where(Transaction.id == saved.id))).scalar_one()
        assert row.review_reason == f"Total is hard to read | {SPLIT_DROPPED_FOR_REVIEW}"


class TestTotalsCountThePaymentOnce:
    @pytest.mark.asyncio
    async def test_a_replaced_row_is_not_counted_with_its_replacement(
        self, db: AsyncSession, org: Organization, owner: User, houses: list[Property],
    ) -> None:
        old = await _old_split_row(db, org, owner, houses, filed_by_person_at=FILED_AT)

        await _replace(db, old, _txn(org, owner))

        rows = await transaction_list_repo.sum_schedule_e_by_property_line(db, org.id, 2025)
        totals = {row.property_id: Decimal(row.total) for row in rows}
        assert totals == {houses[0].id: Decimal("60.00"), houses[1].id: Decimal("40.00")}
