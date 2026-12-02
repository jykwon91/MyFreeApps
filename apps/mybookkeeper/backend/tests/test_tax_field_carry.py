"""A category taken from another copy of a payment brings tax fields that fit where the row lands.

A merge survivor or a dedup ``replace`` row that takes the other copy's
category takes that copy's ``tax_relevant`` and line with it, but only as far
as its own scope and property allow. A ``False`` the other copy had only
because it was personal was forced, nobody chose it, so a rental row derives
its own. A ``True`` it carries can't make an expense on the owner's home count.
"""
import uuid
from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.category_tax_derivation import carried_schedule_e_line, carried_tax_relevant
from app.models.organization.organization import Organization
from app.models.properties.property_classification import PropertyClassification
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.schemas.transactions.duplicate import DuplicateMergeOverrides
from app.services.extraction.dedup_category_carry import carry_category
from app.services.extraction.dedup_resolution_service import _copy_user_edits, resolve_and_link
from app.services.extraction.dedup_service import DedupDecision
from app.services.transactions import duplicate_service
from tests.test_category_tax_fields import (
    HOME,
    INVESTMENT,
    LINE_7,
    PERSON_FILED_AT,
    _ctx,
    _house,
    _patched,
    _row,
    _seed,
)

LINE_17 = "line_17_utilities"


@pytest.mark.parametrize(
    "source_tax_relevant,source_scope,category,target_scope,classification,expected",
    [
        # A person's (or a reading's) value for the category travels with it.
        (False, "rental", "cleaning_expense", "rental", None, False),
        (True, "rental", "cleaning_expense", None, None, True),
        (False, None, "cleaning_expense", "rental", None, False),
        # A False forced by the personal scope is nobody's choice.
        (False, "personal", "utilities", "rental", None, True),
        (False, "personal", "utilities", None, INVESTMENT, True),
        (False, "personal", "utilities", "rental", HOME, False),
        # A carried True can't beat what the category, scope or property allow.
        (True, "rental", "maintenance", "rental", HOME, False),
        (True, "rental", "mortgage_interest", "rental", HOME, True),
        (True, "rental", "cleaning_expense", "personal", None, False),
        (True, "rental", "uncategorized", "rental", None, False),
        # A business row on the owner's home counts, on Schedule C.
        (True, "business", "utilities", "business", HOME, True),
    ],
)
def test_carried_tax_relevant(
    source_tax_relevant: bool,
    source_scope: str | None,
    category: str,
    target_scope: str | None,
    classification: PropertyClassification | None,
    expected: bool,
) -> None:
    assert carried_tax_relevant(
        source_tax_relevant=source_tax_relevant, source_scope=source_scope, category=category,
        target_scope=target_scope, target_classification=classification,
    ) is expected


@pytest.mark.parametrize(
    "source_line,category,target_scope,expected",
    [
        ("line_19_other", "cleaning_expense", "rental", "line_19_other"),
        (None, "cleaning_expense", "rental", LINE_7),
        (None, "cleaning_expense", None, LINE_7),
        ("line_19_other", "cleaning_expense", "business", None),
        (None, "cleaning_expense", "personal", None),
    ],
)
def test_carried_schedule_e_line(
    source_line: str | None, category: str, target_scope: str | None, expected: str | None,
) -> None:
    assert carried_schedule_e_line(source_line, category, target_scope) == expected


class TestMerge:
    @pytest.mark.asyncio
    async def test_a_rental_survivor_taking_a_personal_copys_category_counts_on_schedule_e(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = _row(test_org, test_user)
        personal = _row(
            test_org, test_user, category="utilities", transaction_scope="personal",
            tax_relevant=False, schedule_e_line=None,
        )
        await _seed(db, bank, personal)

        first, second = _patched(db, "app.services.transactions.duplicate_service")
        with first, second:
            survivor = await duplicate_service.merge_transactions(
                _ctx(test_org, test_user), bank.id, personal.id, bank.id, DuplicateMergeOverrides(),
            )

        assert (
            survivor.transaction_scope, survivor.status, survivor.category,
            survivor.tax_relevant, survivor.schedule_e_line,
        ) == ("rental", "approved", "utilities", True, LINE_17)

    @pytest.mark.asyncio
    async def test_a_survivor_on_the_owners_home_does_not_count_a_carried_expense(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        home = _house(test_org, test_user, HOME)
        await _seed(db, home)
        bank = _row(test_org, test_user, property_id=home.id)
        email = _row(test_org, test_user, category="maintenance", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, bank, email)

        first, second = _patched(db, "app.services.transactions.duplicate_service")
        with first, second:
            survivor = await duplicate_service.merge_transactions(
                _ctx(test_org, test_user), bank.id, email.id, bank.id, DuplicateMergeOverrides(),
            )

        assert (survivor.property_id, survivor.category, survivor.tax_relevant) == (home.id, "maintenance", False)


class TestDedupReplace:
    def test_a_rental_document_taking_a_personal_bank_rows_category_counts_on_schedule_e(self) -> None:
        old = Transaction(
            category="utilities", transaction_type="expense", tax_relevant=False, schedule_e_line=None,
            transaction_scope="personal", filed_by_person_at=None,
        )
        new = Transaction(
            category="uncategorized", transaction_type="expense", tax_relevant=True,
            schedule_e_line=None, transaction_scope=None,
        )

        carry_category(old, new, property_classification=None)

        assert (new.category, new.tax_relevant, new.schedule_e_line, new.transaction_scope) == (
            "utilities", True, LINE_17, None,
        )

    def test_a_carried_true_does_not_count_an_expense_on_the_owners_home(self) -> None:
        home_id = uuid.uuid4()
        old = Transaction(
            category="maintenance", transaction_type="expense", tax_relevant=True, schedule_e_line=LINE_7,
            transaction_scope="rental", property_id=home_id, filed_by_person_at=PERSON_FILED_AT,
        )
        new = Transaction(
            category="uncategorized", transaction_type="expense", tax_relevant=False,
            schedule_e_line=None, transaction_scope=None,
        )

        _copy_user_edits(old, new, {home_id: HOME})

        assert (new.property_id, new.category, new.tax_relevant) == (home_id, "maintenance", False)

    def test_the_scope_carried_over_decides_the_line(self) -> None:
        # The business scope comes over before the category, so the category's
        # Schedule E line never reaches a business row.
        old = Transaction(
            category="cleaning_expense", transaction_type="expense", tax_relevant=True, schedule_e_line=None,
            transaction_scope="business", filed_by_person_at=PERSON_FILED_AT,
        )
        new = Transaction(
            category="uncategorized", transaction_type="expense", tax_relevant=False,
            schedule_e_line=None, transaction_scope=None,
        )

        _copy_user_edits(old, new, {})

        assert (new.transaction_scope, new.category, new.tax_relevant, new.schedule_e_line) == (
            "business", "cleaning_expense", True, None,
        )

    @pytest.mark.asyncio
    async def test_a_replace_looks_up_the_property_the_row_lands_on(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        home = _house(test_org, test_user, HOME)
        await _seed(db, home)
        old = _row(
            test_org, test_user, category="maintenance", tax_relevant=True, schedule_e_line=LINE_7,
            transaction_scope="rental", property_id=home.id, filed_by_person_at=PERSON_FILED_AT,
        )
        await _seed(db, old)
        new = Transaction(
            id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id, vendor="Acme Cleaners",
            transaction_date=date(2026, 6, 15), tax_year=2026, amount=Decimal("100.00"),
            transaction_type="expense", category="uncategorized", tags=["uncategorized"],
            tax_relevant=False, schedule_e_line=None, status="approved",
        )

        saved = await resolve_and_link(
            db, DedupDecision(action="replace", existing_transaction=old, reason="better source"), new, uuid.uuid4(),
        )
        await db.commit()

        assert saved is not None
        assert (saved.property_id, saved.category, saved.tax_relevant) == (home.id, "maintenance", False)
