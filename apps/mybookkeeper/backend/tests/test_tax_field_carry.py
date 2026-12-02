"""A row that ends up with another copy's fields counts only where it lands, and only by choice.

A merge survivor, a kept row or a dedup ``replace`` row settles ``tax_relevant``
from the copies' values: what its final category, scope and property allow,
unless a copy chose to leave it out. A copy's ``False`` is a choice only where
its own category, scope and property would have counted it; one they forced
(personal, uncategorized, an expense on the owner's home) says nothing about
where the row lands. A ``True`` never counts what the landing row's rules leave out.
"""
import uuid
from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.category_tax_derivation import carried_schedule_e_line, settled_tax_relevant, tax_relevant_vote
from app.models.organization.organization import Organization
from app.models.properties.property_classification import PropertyClassification
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.schemas.transactions.duplicate import DuplicateMergeFieldSource, DuplicateMergeOverrides
from app.services.extraction.dedup_resolution_service import _copy_user_edits, resolve_and_link
from app.services.extraction.dedup_service import DedupDecision
from app.services.transactions import duplicate_service
from app.services.transactions.bank_row_classifier import classify_bank_row
from app.services.transactions.category_tax_fields import carry_schedule_e_line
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
LINE_19 = "line_19_other"
DUPLICATE_SERVICE = "app.services.transactions.duplicate_service"


@pytest.mark.parametrize(
    "tax_relevant,category,scope,classification,expected",
    [
        (True, "maintenance", "rental", HOME, True),
        # Left out where it would have counted: someone chose that.
        (False, "cleaning_expense", "rental", None, False),
        (False, "utilities", "business", HOME, False),
        # Left out by the rules: nobody chose it.
        (False, "utilities", "personal", None, None),
        (False, "uncategorized", "rental", None, None),
        (False, "maintenance", "rental", HOME, None),
        (False, "maintenance", None, HOME, None),
    ],
)
def test_tax_relevant_vote(
    tax_relevant: bool,
    category: str,
    scope: str | None,
    classification: PropertyClassification | None,
    expected: bool | None,
) -> None:
    assert tax_relevant_vote(tax_relevant, category, scope, classification) is expected


@pytest.mark.parametrize(
    "votes,category,scope,classification,expected",
    [
        ([None], "cleaning_expense", "rental", None, True),
        ([False], "cleaning_expense", "rental", None, False),
        ([True], "cleaning_expense", None, INVESTMENT, True),
        # A True on any copy is never lost to another's False.
        ([False, True], "cleaning_expense", "rental", None, True),
        ([False, None], "cleaning_expense", "rental", None, False),
        # A True can't beat what the final category, scope or property allow.
        ([True], "maintenance", "rental", HOME, False),
        ([True], "mortgage_interest", "rental", HOME, True),
        ([True], "cleaning_expense", "personal", None, False),
        ([True], "uncategorized", "rental", None, False),
        # A business row on the owner's home counts, on Schedule C.
        ([None], "utilities", "business", HOME, True),
    ],
)
def test_settled_tax_relevant(
    votes: list[bool | None],
    category: str,
    scope: str | None,
    classification: PropertyClassification | None,
    expected: bool,
) -> None:
    assert settled_tax_relevant(votes, category, scope, classification) is expected


@pytest.mark.parametrize(
    "source_line,category,target_scope,expected",
    [
        (LINE_19, "cleaning_expense", "rental", LINE_19),
        (None, "cleaning_expense", "rental", LINE_7),
        (None, "cleaning_expense", None, LINE_7),
        (LINE_19, "cleaning_expense", "business", None),
        (None, "cleaning_expense", "personal", None),
    ],
)
def test_carried_schedule_e_line(
    source_line: str | None, category: str, target_scope: str | None, expected: str | None,
) -> None:
    assert carried_schedule_e_line(source_line, category, target_scope) == expected


@pytest.mark.parametrize(
    "target_line,expected",
    [
        # Nobody can clear a line, so a missing one is never a choice.
        (None, LINE_17),
        (LINE_7, LINE_17),
        # One that isn't the old category's own was chosen, and stays.
        (LINE_19, LINE_19),
    ],
)
def test_carry_schedule_e_line(target_line: str | None, expected: str) -> None:
    target = Transaction(category="utilities", schedule_e_line=target_line, transaction_scope="rental")
    source = Transaction(category="utilities", schedule_e_line=LINE_17)

    carry_schedule_e_line(target, source, old_category="cleaning_expense")

    assert target.schedule_e_line == expected


async def _merge(
    db: AsyncSession, org: Organization, user: User, survivor: Transaction, other: Transaction,
    overrides: DuplicateMergeOverrides | None = None,
) -> Transaction:
    first, second = _patched(db, DUPLICATE_SERVICE)
    with first, second:
        return await duplicate_service.merge_transactions(
            _ctx(org, user), survivor.id, other.id, survivor.id, overrides or DuplicateMergeOverrides(),
        )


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

        survivor = await _merge(db, test_org, test_user, bank, personal)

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

        survivor = await _merge(db, test_org, test_user, bank, email)

        assert (survivor.property_id, survivor.category, survivor.tax_relevant) == (home.id, "maintenance", False)

    @pytest.mark.asyncio
    async def test_a_same_category_survivor_on_the_owners_home_does_not_take_the_copys_true(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        home = _house(test_org, test_user, HOME)
        await _seed(db, home)
        bank = _row(test_org, test_user, property_id=home.id, category="maintenance", schedule_e_line=LINE_7)
        email = _row(test_org, test_user, category="maintenance", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, bank, email)

        survivor = await _merge(db, test_org, test_user, bank, email)

        assert (survivor.property_id, survivor.category, survivor.tax_relevant) == (home.id, "maintenance", False)

    @pytest.mark.asyncio
    async def test_a_false_the_owners_home_forced_does_not_follow_the_category_off_it(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        home = _house(test_org, test_user, HOME)
        await _seed(db, home)
        document = _row(test_org, test_user)
        bank = _row(test_org, test_user, property_id=home.id, category="maintenance", schedule_e_line=LINE_7)
        await _seed(db, document, bank)

        survivor = await _merge(
            db, test_org, test_user, document, bank, DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.a),
        )

        assert (survivor.property_id, survivor.category, survivor.tax_relevant, survivor.schedule_e_line) == (
            None, "maintenance", True, LINE_7,
        )

    @pytest.mark.asyncio
    async def test_a_survivor_with_no_line_takes_the_carried_categorys_line(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        survivor_row = _row(test_org, test_user, category="cleaning_expense", tax_relevant=True)
        email = _row(test_org, test_user, category="utilities", tax_relevant=True, schedule_e_line=LINE_17)
        await _seed(db, survivor_row, email)

        survivor = await _merge(
            db, test_org, test_user, survivor_row, email,
            DuplicateMergeOverrides(category=DuplicateMergeFieldSource.b),
        )

        assert (survivor.category, survivor.tax_relevant, survivor.schedule_e_line) == ("utilities", True, LINE_17)


class TestKeep:
    @pytest.mark.asyncio
    async def test_a_kept_row_on_the_owners_home_does_not_take_the_copys_true(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        home = _house(test_org, test_user, HOME)
        await _seed(db, home)
        bank = _row(test_org, test_user, property_id=home.id, category="maintenance", schedule_e_line=LINE_7)
        email = _row(test_org, test_user, category="maintenance", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, bank, email)

        first, second = _patched(db, DUPLICATE_SERVICE)
        with first, second:
            await duplicate_service.keep_transaction(_ctx(test_org, test_user), bank.id, [email.id])
        await db.refresh(bank)

        assert (bank.deleted_at, bank.tax_relevant) == (None, False)

    @pytest.mark.asyncio
    async def test_a_kept_row_takes_a_true_where_it_counts(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = _row(test_org, test_user, category="maintenance", schedule_e_line=LINE_7)
        email = _row(test_org, test_user, category="maintenance", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, bank, email)

        first, second = _patched(db, DUPLICATE_SERVICE)
        with first, second:
            await duplicate_service.keep_transaction(_ctx(test_org, test_user), bank.id, [email.id])
        await db.refresh(bank)

        assert bank.tax_relevant is True


class TestDedupReplace:
    def test_a_personal_bank_rows_forced_category_does_not_carry(self) -> None:
        forced = classify_bank_row("ACME HARDWARE", Decimal("40"), "personal")
        old = Transaction(
            category=forced.category, transaction_type=forced.transaction_type,
            tax_relevant=forced.tax_relevant, schedule_e_line=forced.schedule_e_line,
            transaction_scope="personal", filed_by_person_at=None, tags=[forced.category],
        )
        new = Transaction(
            category="uncategorized", transaction_type="expense", tax_relevant=False,
            schedule_e_line=None, transaction_scope=None, tags=["uncategorized"],
        )

        _copy_user_edits(old, new, {})

        assert (new.transaction_scope, new.category, new.tax_relevant, new.schedule_e_line) == (
            None, "uncategorized", False, None,
        )

    def test_a_personal_category_a_person_chose_carries_with_its_scope(self) -> None:
        old = Transaction(
            category="utilities", transaction_type="expense", tax_relevant=False, schedule_e_line=None,
            transaction_scope="personal", filed_by_person_at=PERSON_FILED_AT,
        )
        new = Transaction(
            category="uncategorized", transaction_type="expense", tax_relevant=False,
            schedule_e_line=None, transaction_scope=None,
        )

        _copy_user_edits(old, new, {})

        assert (new.transaction_scope, new.category, new.tax_relevant, new.schedule_e_line) == (
            "personal", "utilities", False, None,
        )

    def test_a_false_the_owners_home_forced_does_not_follow_the_category_to_a_rental(self) -> None:
        home_id, rental_id = uuid.uuid4(), uuid.uuid4()
        old = Transaction(
            category="maintenance", transaction_type="expense", tax_relevant=False, schedule_e_line=LINE_7,
            transaction_scope="rental", property_id=home_id, filed_by_person_at=None, tags=["maintenance"],
        )
        new = Transaction(
            category="uncategorized", transaction_type="expense", tax_relevant=False, schedule_e_line=None,
            transaction_scope=None, property_id=rental_id, tags=["uncategorized"],
        )

        _copy_user_edits(old, new, {home_id: HOME, rental_id: INVESTMENT})

        assert (new.property_id, new.category, new.tax_relevant, new.schedule_e_line) == (
            rental_id, "maintenance", True, LINE_7,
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

    def test_the_documents_own_true_is_held_to_the_property_it_lands_on(self) -> None:
        home_id = uuid.uuid4()
        old = Transaction(
            category="maintenance", transaction_type="expense", tax_relevant=False, schedule_e_line=LINE_7,
            transaction_scope="rental", property_id=home_id, filed_by_person_at=PERSON_FILED_AT,
        )
        new = Transaction(
            category="maintenance", transaction_type="expense", tax_relevant=True,
            schedule_e_line=LINE_7, transaction_scope=None,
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
