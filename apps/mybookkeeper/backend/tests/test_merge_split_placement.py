"""A duplicate merge never leaves a row with both a property and split shares.

A split row has no ``property_id`` of its own; its shares are its placement. The
merge picks one row's placement for the survivor, so it must take that row's
whole placement: a property, or the shares — never a property laid over the
survivor's shares, and never a split silently lost with the removed row.
"""
import uuid
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from decimal import Decimal
from unittest.mock import patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.models.organization.organization import Organization
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.models.user.user import User
from app.schemas.transactions.duplicate import DuplicateMergeFieldSource, DuplicateMergeOverrides
from app.services.transactions import duplicate_service
from app.services.transactions.personal_property_error import PersonalPropertyError

FILED_AT = datetime(2026, 5, 1, tzinfo=timezone.utc)


def _house(org: Organization, user: User, name: str) -> Property:
    return Property(id=uuid.uuid4(), organization_id=org.id, user_id=user.id, name=name, address=name)


def _row(org: Organization, user: User, **fields: object) -> Transaction:
    values: dict[str, object] = {
        "id": uuid.uuid4(), "organization_id": org.id, "user_id": user.id,
        "transaction_date": date(2026, 5, 1), "tax_year": 2026, "vendor": "Zelle payment to Jason Law",
        "amount": Decimal("100.00"), "transaction_type": "expense", "category": "maintenance",
        "tags": [], "status": "approved", "tax_relevant": True,
    }
    values.update(fields)
    return Transaction(**values)


def _shared(txn: Transaction, shares: list[tuple[uuid.UUID, str]]) -> Transaction:
    txn.property_splits = [
        TransactionPropertySplit(property_id=pid, amount=Decimal(amount)) for pid, amount in shares
    ]
    return txn


def _shares_of(txn: Transaction) -> dict[uuid.UUID, Decimal]:
    return {share.property_id: share.amount for share in txn.property_splits}


async def _merge(
    db: AsyncSession, org: Organization, user: User, a: Transaction, b: Transaction,
    survivor: Transaction, overrides: DuplicateMergeOverrides | None = None,
) -> Transaction:
    @asynccontextmanager
    async def _fake():
        yield db

    ctx = RequestContext(organization_id=org.id, user_id=user.id, org_role="owner")
    with (
        patch("app.services.transactions.duplicate_service.AsyncSessionLocal", _fake),
        patch("app.services.transactions.duplicate_service.unit_of_work", _fake),
    ):
        return await duplicate_service.merge_transactions(
            ctx, a.id, b.id, survivor.id, overrides or DuplicateMergeOverrides(),
        )


async def _seed(
    db: AsyncSession, org: Organization, user: User, *rows: Transaction,
) -> tuple[Property, Property]:
    one, two = _house(org, user, "6732 Peerless"), _house(org, user, "6734 Peerless")
    db.add_all([one, two])
    await db.flush()
    db.add_all(rows)
    await db.commit()
    return one, two


class TestAutoPickedPlacement:
    @pytest.mark.asyncio
    async def test_a_split_survivor_keeps_its_shares_and_takes_no_property(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        survivor = _shared(_row(test_org, test_user), [(one.id, "50.00"), (two.id, "50.00")])
        loser = _row(test_org, test_user, property_id=three.id)
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.property_id is None
        assert _shares_of(merged) == {one.id: Decimal("50.00"), two.id: Decimal("50.00")}

    @pytest.mark.asyncio
    async def test_a_split_loser_hands_its_shares_to_a_survivor_with_no_placement(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _row(test_org, test_user)
        loser = _shared(_row(test_org, test_user), [(one.id, "70.00"), (two.id, "30.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.property_id is None
        assert _shares_of(merged) == {one.id: Decimal("70.00"), two.id: Decimal("30.00")}

    @pytest.mark.asyncio
    async def test_a_split_outranks_a_single_property_on_the_other_copy(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        survivor = _row(test_org, test_user, property_id=three.id)
        loser = _shared(_row(test_org, test_user), [(one.id, "60.00"), (two.id, "40.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.property_id is None
        assert _shares_of(merged) == {one.id: Decimal("60.00"), two.id: Decimal("40.00")}

    @pytest.mark.asyncio
    async def test_shares_taken_from_the_loser_follow_the_survivors_amount(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _row(test_org, test_user, amount=Decimal("200.00"), extraction_id=uuid.uuid4())
        loser = _shared(_row(test_org, test_user), [(one.id, "70.00"), (two.id, "30.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.amount == Decimal("200.00")
        assert _shares_of(merged) == {one.id: Decimal("140.00"), two.id: Decimal("60.00")}

    @pytest.mark.asyncio
    async def test_a_person_filed_loser_marks_the_survivor_filed(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _row(test_org, test_user)
        loser = _shared(_row(test_org, test_user, filed_by_person_at=FILED_AT), [(one.id, "50.00"), (two.id, "50.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.filed_by_person_at == FILED_AT

    @pytest.mark.asyncio
    async def test_two_plain_properties_still_prefer_the_one_that_is_set(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _row(test_org, test_user)
        loser = _row(test_org, test_user)
        one, _ = await _seed(db, test_org, test_user, survivor, loser)
        loser.property_id = one.id
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.property_id == one.id
        assert merged.property_splits == []


class TestPickedByHand:
    @pytest.mark.asyncio
    async def test_picking_the_losers_property_ends_the_survivors_split(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        survivor = _shared(_row(test_org, test_user), [(one.id, "50.00"), (two.id, "50.00")])
        loser = _row(test_org, test_user, property_id=three.id)
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(
            db, test_org, test_user, survivor, loser, survivor,
            DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.b),
        )

        assert merged.property_id == three.id
        assert merged.property_splits == []

    @pytest.mark.asyncio
    async def test_picking_a_row_with_no_property_ends_the_survivors_split(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _shared(_row(test_org, test_user), [(one.id, "50.00"), (two.id, "50.00")])
        loser = _row(test_org, test_user)
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(
            db, test_org, test_user, survivor, loser, survivor,
            DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.b),
        )

        assert merged.property_id is None
        assert merged.property_splits == []

    @pytest.mark.asyncio
    async def test_picking_a_split_row_for_a_personal_survivor_is_refused(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _row(test_org, test_user, transaction_scope="personal", tax_relevant=False)
        loser = _shared(_row(test_org, test_user), [(one.id, "50.00"), (two.id, "50.00")])
        db.add_all([survivor, loser])
        await db.commit()

        with pytest.raises(PersonalPropertyError):
            await _merge(
                db, test_org, test_user, survivor, loser, survivor,
                DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.b),
            )

        assert loser.deleted_at is None
        assert len(loser.property_splits) == 2
