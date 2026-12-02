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
from app.repositories.transactions import transaction_list_repo
from app.schemas.transactions.duplicate import DuplicateMergeFieldSource, DuplicateMergeOverrides
from app.services.transactions import duplicate_service
from app.services.transactions.personal_property_error import PersonalPropertyError

FILED_AT = datetime(2026, 5, 1, tzinfo=timezone.utc)


def _house(org: Organization, user: User, name: str) -> Property:
    return Property(id=uuid.uuid4(), organization_id=org.id, user_id=user.id, name=name, address=name)


def _naive(moment: datetime) -> datetime:
    """SQLite hands a reloaded timestamp back without its zone; Postgres keeps it."""
    return moment.replace(tzinfo=None)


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

        assert _naive(merged.filed_by_person_at) == _naive(FILED_AT)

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

    @pytest.mark.asyncio
    async def test_picking_a_split_row_whose_properties_were_deleted_is_still_refused(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _row(test_org, test_user, transaction_scope="personal", tax_relevant=False)
        loser = _shared(_row(test_org, test_user), [(None, "50.00"), (None, "50.00")])
        db.add_all([survivor, loser])
        await db.commit()

        with pytest.raises(PersonalPropertyError):
            await _merge(
                db, test_org, test_user, survivor, loser, survivor,
                DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.b),
            )

        assert loser.deleted_at is None

    @pytest.mark.asyncio
    async def test_a_hand_pick_files_the_survivor_as_the_persons(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _row(test_org, test_user)
        loser = _row(test_org, test_user)
        one, two = await _seed(db, test_org, test_user, survivor, loser)
        # Both are placed alike, so the default keeps the survivor's: taking the other's is a hand pick.
        survivor.property_id = two.id
        loser.property_id = one.id
        await db.commit()

        merged = await _merge(
            db, test_org, test_user, survivor, loser, survivor,
            DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.b),
        )

        assert merged.property_id == one.id
        assert merged.filed_by_person_at is not None

    @pytest.mark.asyncio
    async def test_naming_the_other_row_when_both_are_filed_alike_is_not_a_hand_pick(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _row(test_org, test_user)
        loser = _row(test_org, test_user)
        one, _ = await _seed(db, test_org, test_user, survivor, loser)
        survivor.property_id = one.id
        loser.property_id = one.id
        await db.commit()

        merged = await _merge(
            db, test_org, test_user, survivor, loser, survivor,
            DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.b),
        )

        assert merged.property_id == one.id
        assert merged.filed_by_person_at is None

    @pytest.mark.asyncio
    async def test_naming_the_other_row_when_both_are_split_alike_is_not_a_hand_pick(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _shared(_row(test_org, test_user), [(one.id, "60.00"), (two.id, "40.00")])
        loser = _shared(_row(test_org, test_user), [(two.id, "40.00"), (one.id, "60.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(
            db, test_org, test_user, survivor, loser, survivor,
            DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.b),
        )

        assert _shares_of(merged) == {one.id: Decimal("60.00"), two.id: Decimal("40.00")}
        assert merged.filed_by_person_at is None

    @pytest.mark.asyncio
    async def test_two_splits_with_different_amounts_are_filed_differently(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _shared(_row(test_org, test_user), [(one.id, "60.00"), (two.id, "40.00")])
        loser = _shared(_row(test_org, test_user), [(one.id, "50.00"), (two.id, "50.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(
            db, test_org, test_user, survivor, loser, survivor,
            DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.b),
        )

        assert _shares_of(merged) == {one.id: Decimal("50.00"), two.id: Decimal("50.00")}
        assert merged.filed_by_person_at is not None

    @pytest.mark.asyncio
    async def test_the_dialogs_full_override_set_can_name_the_split_row(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        survivor = _row(test_org, test_user, property_id=three.id)
        loser = _shared(_row(test_org, test_user), [(one.id, "70.00"), (two.id, "30.00")])
        db.add_all([survivor, loser])
        await db.commit()
        side = DuplicateMergeFieldSource
        dialog = DuplicateMergeOverrides(
            transaction_date=side.a, vendor=side.a, description=side.a, amount=side.a, category=side.a,
            property_id=side.b, payment_method=side.a, channel=side.a,
        )

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor, dialog)

        assert merged.property_id is None
        assert _shares_of(merged) == {one.id: Decimal("70.00"), two.id: Decimal("30.00")}
        # The split is also what the rows make the default, so sending it is not a hand pick.
        assert merged.filed_by_person_at is None

    @pytest.mark.asyncio
    async def test_a_pick_made_against_older_rows_is_applied_as_chosen_and_filed(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        survivor = _row(test_org, test_user, property_id=three.id)
        # The dialog previewed the survivor's property; the other row was split since.
        loser = _shared(_row(test_org, test_user), [(one.id, "70.00"), (two.id, "30.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(
            db, test_org, test_user, survivor, loser, survivor,
            DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.a),
        )

        assert merged.property_id == three.id
        assert not merged.property_splits
        assert merged.filed_by_person_at is not None

    @pytest.mark.asyncio
    async def test_the_dialogs_full_override_set_can_keep_the_split_survivor(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        survivor = _shared(_row(test_org, test_user), [(one.id, "70.00"), (two.id, "30.00")])
        loser = _row(test_org, test_user, property_id=three.id)
        db.add_all([survivor, loser])
        await db.commit()
        side = DuplicateMergeFieldSource
        dialog = DuplicateMergeOverrides(
            transaction_date=side.a, vendor=side.a, description=side.a, amount=side.a, category=side.a,
            property_id=side.a, payment_method=side.a, channel=side.a,
        )

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor, dialog)

        assert merged.property_id is None
        assert _shares_of(merged) == {one.id: Decimal("70.00"), two.id: Decimal("30.00")}

    @pytest.mark.asyncio
    async def test_an_automatic_pick_leaves_the_survivor_unfiled(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _row(test_org, test_user)
        loser = _row(test_org, test_user)
        one, _ = await _seed(db, test_org, test_user, survivor, loser)
        loser.property_id = one.id
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.property_id == one.id
        assert merged.filed_by_person_at is None


class TestTotalsCountThePaymentOnce:
    @pytest.mark.asyncio
    async def test_a_merged_away_split_row_is_not_counted_with_the_survivor(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        line = "line_7_cleaning_maintenance"
        survivor = _row(test_org, test_user, schedule_e_line=line)
        loser = _shared(_row(test_org, test_user, schedule_e_line=line), [(one.id, "60.00"), (two.id, "40.00")])
        db.add_all([survivor, loser])
        await db.commit()

        await _merge(db, test_org, test_user, survivor, loser, survivor)

        rows = await transaction_list_repo.sum_schedule_e_by_property_line(db, test_org.id, 2026)
        assert {row.property_id: Decimal(row.total) for row in rows} == {
            one.id: Decimal("60.00"), two.id: Decimal("40.00"),
        }


class TestRowIsConsistentBeforeSharesMove:
    """Moving shares flushes, so the row's type, transfer and scope fields must already agree."""

    @pytest.mark.asyncio
    async def test_an_uncategorized_expense_survivor_takes_an_income_loser_with_a_split(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _row(test_org, test_user, category="uncategorized", transaction_type="expense")
        loser = _shared(
            _row(test_org, test_user, category="rental_revenue", transaction_type="income"),
            [(one.id, "60.00"), (two.id, "40.00")],
        )
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert (merged.category, merged.transaction_type) == ("rental_revenue", "income")
        assert merged.property_id is None
        assert _shares_of(merged) == {one.id: Decimal("60.00"), two.id: Decimal("40.00")}

    @pytest.mark.asyncio
    async def test_a_transfer_survivor_that_picks_an_expense_category_takes_the_split(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _row(test_org, test_user, category="transfer", transaction_type="transfer", tax_relevant=False)
        loser = _shared(_row(test_org, test_user), [(one.id, "50.00"), (two.id, "50.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(
            db, test_org, test_user, survivor, loser, survivor,
            DuplicateMergeOverrides(category=DuplicateMergeFieldSource.b),
        )

        assert (merged.category, merged.transaction_type) == ("maintenance", "expense")
        assert _shares_of(merged) == {one.id: Decimal("50.00"), two.id: Decimal("50.00")}

    @pytest.mark.asyncio
    async def test_a_personal_survivor_that_auto_picks_a_split_ends_with_no_placement(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _row(test_org, test_user, transaction_scope="personal", tax_relevant=False)
        loser = _shared(_row(test_org, test_user), [(one.id, "50.00"), (two.id, "50.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.transaction_scope == "personal"
        assert merged.property_id is None
        assert merged.property_splits == []
        assert loser.deleted_at is not None


class TestSharesTheMergeDiscards:
    @pytest.mark.asyncio
    async def test_a_survivor_split_too_small_for_the_new_amount_is_not_refused_when_its_shares_are_replaced(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        survivor = _shared(_row(test_org, test_user, amount=Decimal("0.02")), [(one.id, "0.01"), (two.id, "0.01")])
        loser = _row(test_org, test_user, amount=Decimal("0.01"), property_id=three.id, filed_by_person_at=FILED_AT)
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(
            db, test_org, test_user, survivor, loser, survivor,
            DuplicateMergeOverrides(amount=DuplicateMergeFieldSource.b),
        )

        assert merged.amount == Decimal("0.01")
        assert merged.property_id == three.id
        assert merged.property_splits == []


class TestPlacementPrecedence:
    """A placement a person filed, then a split, then a single property, then none."""

    @pytest.mark.asyncio
    async def test_a_person_filed_property_beats_a_rule_split_and_stays_filed(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        survivor = _shared(_row(test_org, test_user), [(one.id, "50.00"), (two.id, "50.00")])
        loser = _row(test_org, test_user, property_id=three.id, filed_by_person_at=FILED_AT)
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.property_id == three.id
        assert merged.property_splits == []
        assert _naive(merged.filed_by_person_at) == _naive(FILED_AT)

    @pytest.mark.asyncio
    async def test_the_later_of_two_person_filed_placements_wins(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        later = datetime(2026, 6, 1, tzinfo=timezone.utc)
        survivor = _row(test_org, test_user, property_id=three.id, filed_by_person_at=FILED_AT)
        loser = _shared(
            _row(test_org, test_user, filed_by_person_at=later), [(one.id, "50.00"), (two.id, "50.00")],
        )
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.property_id is None
        assert _shares_of(merged) == {one.id: Decimal("50.00"), two.id: Decimal("50.00")}
        assert _naive(merged.filed_by_person_at) == _naive(later)

    @pytest.mark.asyncio
    async def test_the_earlier_placement_loses_even_when_it_is_a_split(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        later = datetime(2026, 6, 1, tzinfo=timezone.utc)
        survivor = _shared(
            _row(test_org, test_user, filed_by_person_at=FILED_AT), [(one.id, "50.00"), (two.id, "50.00")],
        )
        loser = _row(test_org, test_user, property_id=three.id, filed_by_person_at=later)
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.property_id == three.id
        assert merged.property_splits == []
        assert _naive(merged.filed_by_person_at) == _naive(later)

    @pytest.mark.asyncio
    async def test_a_rule_split_beats_a_rule_single_property_and_stays_unfiled(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        survivor = _row(test_org, test_user, property_id=three.id)
        loser = _shared(_row(test_org, test_user), [(one.id, "50.00"), (two.id, "50.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.property_id is None
        assert _shares_of(merged) == {one.id: Decimal("50.00"), two.id: Decimal("50.00")}
        assert merged.filed_by_person_at is None

    @pytest.mark.asyncio
    async def test_a_split_beats_no_placement_and_is_rescaled_to_the_survivors_amount(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        db.add_all([one, two])
        await db.flush()
        survivor = _row(test_org, test_user, amount=Decimal("300.00"), extraction_id=uuid.uuid4())
        loser = _shared(_row(test_org, test_user), [(one.id, "50.00"), (two.id, "50.00")])
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert _shares_of(merged) == {one.id: Decimal("150.00"), two.id: Decimal("150.00")}
        assert merged.filed_by_person_at is None

    @pytest.mark.asyncio
    async def test_a_person_filed_loser_with_no_placement_files_the_survivor(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        # The person chose the loser's category; the mark that protects it must reach the survivor
        # whose property came from elsewhere, or a payee rule could refile the merged row.
        survivor = _row(test_org, test_user, category="uncategorized")
        loser = _row(test_org, test_user, category="maintenance", filed_by_person_at=FILED_AT)
        one, _ = await _seed(db, test_org, test_user, survivor, loser)
        survivor.property_id = one.id
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert merged.category == "maintenance"
        assert merged.property_id == one.id
        assert _naive(merged.filed_by_person_at) == _naive(FILED_AT)

    @pytest.mark.asyncio
    async def test_a_person_filed_survivor_stays_filed_when_the_loser_was_not(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _row(test_org, test_user, filed_by_person_at=FILED_AT)
        loser = _row(test_org, test_user)
        await _seed(db, test_org, test_user, survivor, loser)

        merged = await _merge(db, test_org, test_user, survivor, loser, survivor)

        assert _naive(merged.filed_by_person_at) == _naive(FILED_AT)

    @pytest.mark.asyncio
    async def test_a_person_filed_single_property_beats_a_person_filed_split_filed_earlier(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        one, two = _house(test_org, test_user, "6732 Peerless"), _house(test_org, test_user, "6734 Peerless")
        three = _house(test_org, test_user, "6738 Peerless")
        db.add_all([one, two, three])
        await db.flush()
        later = datetime(2026, 6, 1, tzinfo=timezone.utc)
        survivor = _shared(
            _row(test_org, test_user, filed_by_person_at=FILED_AT), [(one.id, "50.00"), (two.id, "50.00")],
        )
        loser = _row(test_org, test_user, property_id=three.id, filed_by_person_at=later)
        db.add_all([survivor, loser])
        await db.commit()

        merged = await _merge(db, test_org, test_user, survivor, loser, loser)

        assert merged.property_id == three.id
        assert merged.property_splits == []
        assert _naive(merged.filed_by_person_at) == _naive(later)
