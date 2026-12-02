"""Tests for what a category correction teaches about a vendor's other rows."""
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date, datetime, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.category_tax_derivation import schedule_e_line_after_category_change
from app.models.classification.classification_rule import ClassificationRule
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories import transaction_repo
from app.services.classification import rule_learning_service


def _txn(org: Organization, user: User, category: str, line: str | None, **kwargs) -> Transaction:
    base = dict(
        id=uuid.uuid4(),
        organization_id=org.id,
        user_id=user.id,
        transaction_date=date(2025, 6, 15),
        tax_year=2025,
        vendor="Chase Mortgage",
        amount=Decimal("100.00"),
        transaction_type="expense",
        category=category,
        schedule_e_line=line,
        status="approved",
        tax_relevant=True,
    )
    base.update(kwargs)
    return Transaction(**base)


async def _correct(db: AsyncSession, user: User, txn: Transaction, old_category: str) -> int:
    with patch.object(rule_learning_service, "record_event", AsyncMock()):
        return await rule_learning_service.learn_from_correction(
            db,
            organization_id=txn.organization_id,
            user_id=user.id,
            transaction=txn,
            old_category=old_category,
        )


class TestMortgageCorrections:
    @pytest.mark.asyncio
    async def test_correcting_one_row_to_principal_leaves_the_vendors_interest_alone(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected = _txn(test_org, test_user, "mortgage_principal", None)
        interest = _txn(test_org, test_user, "mortgage_interest", "line_12_mortgage_interest")
        db.add_all([corrected, interest])
        await db.flush()

        count = await _correct(db, test_user, corrected, "mortgage_interest")

        assert count == 0
        assert interest.category == "mortgage_interest"
        assert interest.schedule_e_line == "line_12_mortgage_interest"

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "old_category,new_category",
        [
            ("mortgage_interest", "mortgage_principal"),
            ("mortgage_principal", "mortgage_interest"),
            ("uncategorized", "mortgage_principal"),
            ("uncategorized", "mortgage_interest"),
            ("mortgage_interest", "insurance"),
        ],
    )
    async def test_no_vendor_rule_is_learned(
        self, db: AsyncSession, test_user: User, test_org: Organization,
        old_category: str, new_category: str,
    ) -> None:
        corrected = _txn(test_org, test_user, new_category, None)
        db.add(corrected)
        await db.flush()

        await _correct(db, test_user, corrected, old_category)

        rules = (await db.execute(select(ClassificationRule))).scalars().all()
        assert rules == []


class TestRetroactiveLine:
    @pytest.mark.asyncio
    async def test_siblings_move_to_the_new_line(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected = _txn(test_org, test_user, "insurance", "line_9_insurance", vendor="Acme")
        sibling = _txn(test_org, test_user, "other_expense", "line_19_other", vendor="Acme")
        db.add_all([corrected, sibling])
        await db.flush()

        count = await rule_learning_service._retroactive_category_fix(
            db, test_org.id, "Acme", "insurance", "other_expense", None, corrected.id,
        )

        assert count == 1
        assert sibling.category == "insurance"
        assert sibling.schedule_e_line == "line_9_insurance"

    @pytest.mark.asyncio
    async def test_a_line_someone_chose_stays(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected = _txn(test_org, test_user, "insurance", "line_9_insurance", vendor="Acme")
        chosen = _txn(test_org, test_user, "other_expense", "line_13_other_interest", vendor="Acme")
        db.add_all([corrected, chosen])
        await db.flush()

        await rule_learning_service._retroactive_category_fix(
            db, test_org.id, "Acme", "insurance", "other_expense", None, corrected.id,
        )

        assert chosen.schedule_e_line == "line_13_other_interest"


class TestRetroactivePropertyFix:
    @pytest.mark.asyncio
    async def test_siblings_at_the_same_address_move_to_the_new_property(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected = _txn(test_org, test_user, "utilities", None, vendor="Acme", address="12 Main St")
        sibling = _txn(test_org, test_user, "utilities", None, vendor="Acme", address="12 Main St")
        elsewhere = _txn(test_org, test_user, "utilities", None, vendor="Acme", address="9 Oak Ave")
        db.add_all([corrected, sibling, elsewhere])
        await db.flush()
        new_property = uuid.uuid4()

        count = await rule_learning_service._retroactive_property_fix(
            db, test_org.id, "Acme", "12 Main St", new_property, corrected.id,
        )

        assert count == 1
        assert sibling.property_id == new_property
        assert elsewhere.property_id is None

    @pytest.mark.asyncio
    async def test_a_row_re_scoped_to_personal_after_the_read_is_skipped(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected, sibling, raced = _address_trio(test_org, test_user)
        db.add_all([corrected, sibling, raced])
        await db.flush()
        new_property = uuid.uuid4()

        with _change_after_read(db, raced.id, transaction_scope="personal", tax_relevant=False):
            count = await rule_learning_service._retroactive_property_fix(
                db, test_org.id, "Acme", "12 Main St", new_property, corrected.id,
            )

        assert count == 1
        assert sibling.property_id == new_property
        assert raced.property_id is None

    @pytest.mark.asyncio
    async def test_a_row_hand_filed_after_the_read_is_skipped(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected, sibling, raced = _address_trio(test_org, test_user)
        db.add_all([corrected, sibling, raced])
        await db.flush()

        with _change_after_read(db, raced.id, filed_by_person_at=datetime(2025, 7, 1, tzinfo=timezone.utc)):
            count = await rule_learning_service._retroactive_property_fix(
                db, test_org.id, "Acme", "12 Main St", uuid.uuid4(), corrected.id,
            )

        assert count == 1
        assert raced.property_id is None

    @pytest.mark.asyncio
    async def test_the_checks_after_the_lock_see_the_fresh_property(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected, sibling, raced = _address_trio(test_org, test_user)
        db.add_all([corrected, sibling, raced])
        await db.flush()
        new_property = uuid.uuid4()

        # Already on the new property by the time the lock reloads it: nothing to change.
        with _change_after_read(db, raced.id, property_id=new_property):
            count = await rule_learning_service._retroactive_property_fix(
                db, test_org.id, "Acme", "12 Main St", new_property, corrected.id,
            )

        assert count == 1
        assert raced.property_id == new_property


    @pytest.mark.asyncio
    @pytest.mark.parametrize("change", [{"address": "9 Oak Ave"}, {"vendor": "Other Co"}])
    async def test_a_row_whose_address_or_vendor_changed_after_the_read_is_skipped(
        self, db: AsyncSession, test_user: User, test_org: Organization, change: dict[str, str],
    ) -> None:
        corrected, sibling, raced = _address_trio(test_org, test_user)
        db.add_all([corrected, sibling, raced])
        await db.flush()

        with _change_after_read(db, raced.id, **change):
            count = await rule_learning_service._retroactive_property_fix(
                db, test_org.id, "Acme", "12 Main St", uuid.uuid4(), corrected.id,
            )

        assert count == 1
        assert raced.property_id is None


class TestRetroactiveCategoryFixRaces:
    @pytest.mark.asyncio
    async def test_a_row_re_scoped_to_personal_after_the_read_is_skipped(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected, sibling, raced = _category_trio(test_org, test_user)
        db.add_all([corrected, sibling, raced])
        await db.flush()

        with _change_after_read(
            db, raced.id, transaction_scope="personal", tax_relevant=False, schedule_e_line=None,
        ):
            count = await rule_learning_service._retroactive_category_fix(
                db, test_org.id, "Acme", "insurance", "other_expense", None, corrected.id,
            )

        assert count == 1
        assert sibling.category == "insurance"
        assert raced.category == "other_expense"

    @pytest.mark.asyncio
    async def test_a_row_hand_filed_after_the_read_is_skipped(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected, sibling, raced = _category_trio(test_org, test_user)
        db.add_all([corrected, sibling, raced])
        await db.flush()

        with _change_after_read(db, raced.id, filed_by_person_at=datetime(2025, 7, 1, tzinfo=timezone.utc)):
            count = await rule_learning_service._retroactive_category_fix(
                db, test_org.id, "Acme", "insurance", "other_expense", None, corrected.id,
            )

        assert count == 1
        assert raced.category == "other_expense"

    @pytest.mark.asyncio
    async def test_the_checks_after_the_lock_see_the_fresh_category(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        corrected, sibling, raced = _category_trio(test_org, test_user)
        db.add_all([corrected, sibling, raced])
        await db.flush()

        # Recategorised by someone else to a line the rule doesn't fix, before the lock.
        with _change_after_read(db, raced.id, category="maintenance", schedule_e_line="line_14_repairs"):
            count = await rule_learning_service._retroactive_category_fix(
                db, test_org.id, "Acme", "insurance", "other_expense", None, corrected.id,
            )

        assert count == 1
        assert raced.category == "maintenance"


def _address_trio(org: Organization, user: User) -> tuple[Transaction, Transaction, Transaction]:
    return tuple(  # type: ignore[return-value]
        _txn(org, user, "utilities", None, vendor="Acme", address="12 Main St") for _ in range(3)
    )


def _category_trio(org: Organization, user: User) -> tuple[Transaction, Transaction, Transaction]:
    corrected = _txn(org, user, "insurance", "line_9_insurance", vendor="Acme")
    return (
        corrected,
        _txn(org, user, "other_expense", "line_19_other", vendor="Acme"),
        _txn(org, user, "other_expense", "line_19_other", vendor="Acme"),
    )


@contextmanager
def _change_after_read(db: AsyncSession, txn_id: uuid.UUID, **values: object) -> Iterator[None]:
    """Run the retroactive read, then change a row in the database before the rule locks it."""
    real_read = transaction_repo.find_by_vendor_for_retroactive

    async def read_then_change(*args: object, **kwargs: object) -> list[Transaction]:
        candidates = await real_read(*args, **kwargs)
        await db.execute(
            update(Transaction).where(Transaction.id == txn_id).values(**values)
            .execution_options(synchronize_session=False),
        )
        return candidates

    with patch.object(transaction_repo, "find_by_vendor_for_retroactive", read_then_change):
        yield


class TestLineAfterCategoryChange:
    def test_follows_the_category(self) -> None:
        assert schedule_e_line_after_category_change(
            "line_12_mortgage_interest", "mortgage_interest", "mortgage_principal", "rental",
        ) is None
        assert schedule_e_line_after_category_change(
            None, "uncategorized", "mortgage_interest", "rental",
        ) == "line_12_mortgage_interest"

    def test_keeps_a_line_that_was_not_the_categorys_own(self) -> None:
        assert schedule_e_line_after_category_change(
            "line_13_other_interest", "other_expense", "insurance", "rental",
        ) == "line_13_other_interest"

    def test_a_business_row_gets_no_schedule_e_line(self) -> None:
        assert schedule_e_line_after_category_change(
            None, "uncategorized", "insurance", "business",
        ) is None
