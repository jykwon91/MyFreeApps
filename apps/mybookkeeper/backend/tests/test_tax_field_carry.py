"""A row that ends up with another copy's fields counts only where it lands, and only by choice.

A merge survivor, a kept row or a dedup ``replace`` row settles ``tax_relevant``
from the copies' votes, taken before anything changes. The vote of the row
whose value applies decides: the survivor's own, the copy whose category a
merge took, or a dedup's person-filed old row, else the document. A dedup
falls back to the other row's vote where that one has none. A ``False`` is a choice only
where its own category and scope would have counted it; one they forced
(personal, uncategorized, a loan repayment) is no vote. Whatever decides, a
row never counts what its final category and scope leave out.
"""
import uuid
from datetime import date, datetime
from decimal import Decimal

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.category_tax_derivation import carried_schedule_e_line, settled_tax_relevant, tax_relevant_vote
from app.core.plaid_constants import PLAID_EXTERNAL_SOURCE
from app.core.tags import transaction_type_for_category
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.schemas.transactions.duplicate import DuplicateMergeFieldSource, DuplicateMergeOverrides
from app.services.extraction.dedup_resolution_service import _copy_user_edits, resolve_and_link
from app.services.extraction.dedup_service import DedupDecision
from app.services.plaid import plaid_copy_reconciler
from app.services.transactions import duplicate_service
from app.services.transactions.bank_row_classifier import classify_bank_row
from app.services.transactions.category_tax_fields import carry_schedule_e_line
from tests.test_category_tax_fields import LINE_7, PERSON_FILED_AT, _ctx, _home, _patched, _row, _seed

LINE_17 = "line_17_utilities"
LINE_19 = "line_19_other"
DUPLICATE_SERVICE = "app.services.transactions.duplicate_service"


@pytest.mark.parametrize(
    "tax_relevant,category,scope,expected",
    [
        (True, "maintenance", "rental", True),
        # Left out where it would have counted: someone chose that.
        (False, "cleaning_expense", "rental", False),
        (False, "maintenance", None, False),
        (False, "utilities", "business", False),
        # Left out by the rules: nobody chose it.
        (False, "utilities", "personal", None),
        (False, "uncategorized", "rental", None),
        (False, "mortgage_principal", "rental", None),
    ],
)
def test_tax_relevant_vote(tax_relevant: bool, category: str, scope: str | None, expected: bool | None) -> None:
    assert tax_relevant_vote(tax_relevant, category, scope) is expected


@pytest.mark.parametrize(
    "own,others,category,scope,expected",
    [
        (None, [], "cleaning_expense", "rental", True),
        (False, [], "cleaning_expense", "rental", False),
        (True, [], "cleaning_expense", None, True),
        # The deciding vote beats the others either way.
        (False, [True], "cleaning_expense", "rental", False),
        (True, [False], "cleaning_expense", "rental", True),
        # With no vote of its own, the others count: a True among them first.
        (None, [False, True], "cleaning_expense", "rental", True),
        (None, [False, None], "cleaning_expense", "rental", False),
        # Nothing beats what the final category or scope allow.
        (True, [], "cleaning_expense", "personal", False),
        (None, [True], "uncategorized", "rental", False),
        (True, [], "mortgage_principal", "rental", False),
        (None, [None], "utilities", "business", True),
    ],
)
def test_settled_tax_relevant(
    own: bool | None, others: list[bool | None], category: str, scope: str | None, expected: bool,
) -> None:
    assert settled_tax_relevant(own, others, category, scope) is expected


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


async def _keep(db: AsyncSession, org: Organization, user: User, keep: Transaction, delete: Transaction) -> None:
    first, second = _patched(db, DUPLICATE_SERVICE)
    with first, second:
        await duplicate_service.keep_transaction(_ctx(org, user), keep.id, [delete.id])
    await db.refresh(keep)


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
    async def test_a_false_the_copy_chose_follows_its_category(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = _row(test_org, test_user)
        email = _row(test_org, test_user, category="cleaning_expense", tax_relevant=False, schedule_e_line=LINE_7)
        await _seed(db, bank, email)

        survivor = await _merge(db, test_org, test_user, bank, email)

        assert (survivor.category, survivor.tax_relevant, survivor.schedule_e_line) == (
            "cleaning_expense", False, LINE_7,
        )

    @pytest.mark.asyncio
    async def test_a_survivor_that_stays_uncategorized_does_not_take_the_copys_true(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = _row(test_org, test_user)
        email = _row(test_org, test_user, category="maintenance", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, bank, email)

        survivor = await _merge(
            db, test_org, test_user, bank, email, DuplicateMergeOverrides(category=DuplicateMergeFieldSource.a),
        )

        assert (survivor.category, survivor.tax_relevant) == ("uncategorized", False)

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

    @pytest.mark.asyncio
    async def test_a_survivors_chosen_false_outlasts_the_copys_true_on_a_kept_category(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        survivor_row = _row(test_org, test_user, category="maintenance", tax_relevant=False, schedule_e_line=LINE_7)
        email = _row(test_org, test_user, category="maintenance", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, survivor_row, email)

        survivor = await _merge(db, test_org, test_user, survivor_row, email)

        assert (survivor.category, survivor.tax_relevant, survivor.schedule_e_line) == ("maintenance", False, LINE_7)

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "survivor_scope,copy_scope,copy_tax_relevant,copy_line,expected",
        [
            # A taken category comes with the copy's choice, held to the survivor's scope.
            ("rental", "business", False, None, (False, LINE_7)),
            ("business", "rental", True, LINE_7, (True, None)),
        ],
    )
    async def test_a_taken_category_brings_the_copys_vote(
        self, db: AsyncSession, test_user: User, test_org: Organization, survivor_scope: str, copy_scope: str,
        copy_tax_relevant: bool, copy_line: str | None, expected: tuple[bool, str | None],
    ) -> None:
        survivor_row = _row(test_org, test_user, transaction_scope=survivor_scope)
        copy = _row(
            test_org, test_user, category="maintenance", transaction_scope=copy_scope,
            tax_relevant=copy_tax_relevant, schedule_e_line=copy_line,
        )
        await _seed(db, survivor_row, copy)

        survivor = await _merge(
            db, test_org, test_user, survivor_row, copy, DuplicateMergeOverrides(category=DuplicateMergeFieldSource.b),
        )

        assert (survivor.transaction_scope, survivor.category) == (survivor_scope, "maintenance")
        assert (survivor.tax_relevant, survivor.schedule_e_line) == expected


class TestKeep:
    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "kept_tax_relevant,copy_category,copy_tax_relevant,expected",
        [
            # The kept row's own choice decides, either way.
            (False, "maintenance", True, False),
            (True, "utilities", False, True),
        ],
    )
    async def test_the_kept_rows_own_vote_decides(
        self, db: AsyncSession, test_user: User, test_org: Organization,
        kept_tax_relevant: bool, copy_category: str, copy_tax_relevant: bool, expected: bool,
    ) -> None:
        bank = _row(test_org, test_user, category="maintenance", tax_relevant=kept_tax_relevant, schedule_e_line=LINE_7)
        email = _row(test_org, test_user, category=copy_category, tax_relevant=copy_tax_relevant)
        await _seed(db, bank, email)

        await _keep(db, test_org, test_user, bank, email)

        assert (bank.deleted_at, bank.category, bank.tax_relevant) == (None, "maintenance", expected)

    @pytest.mark.asyncio
    async def test_a_kept_uncategorized_row_does_not_take_the_copys_true(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = _row(test_org, test_user)
        email = _row(test_org, test_user, category="maintenance", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, bank, email)

        await _keep(db, test_org, test_user, bank, email)

        assert (bank.category, bank.tax_relevant) == ("uncategorized", False)


class TestPlaidCopyFold:
    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "on_file_tax_relevant,synced_tax_relevant",
        [(False, True), (True, False)],
    )
    async def test_the_row_on_file_keeps_its_own_vote(
        self, db: AsyncSession, test_user: User, test_org: Organization,
        on_file_tax_relevant: bool, synced_tax_relevant: bool,
    ) -> None:
        on_file = _row(test_org, test_user, category="maintenance", tax_relevant=on_file_tax_relevant)
        synced = _row(
            test_org, test_user, category="maintenance", tax_relevant=synced_tax_relevant,
            external_source=PLAID_EXTERNAL_SOURCE, external_id="plaid-copy-1",
        )
        await _seed(db, on_file, synced)

        merged = await plaid_copy_reconciler.merge_stored_copies(db, organization_id=test_org.id)

        assert merged == 1
        assert synced.deleted_at is not None
        assert (on_file.deleted_at, on_file.external_id, on_file.tax_relevant) == (
            None, "plaid-copy-1", on_file_tax_relevant,
        )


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

        _copy_user_edits(old, new)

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

        _copy_user_edits(old, new)

        assert (new.transaction_scope, new.category, new.tax_relevant, new.schedule_e_line) == (
            "personal", "utilities", False, None,
        )

    def test_the_documents_own_true_is_held_to_the_scope_a_person_chose(self) -> None:
        old = Transaction(
            category="maintenance", transaction_type="expense", tax_relevant=False, schedule_e_line=None,
            transaction_scope="personal", filed_by_person_at=PERSON_FILED_AT,
        )
        new = Transaction(
            category="maintenance", transaction_type="expense", tax_relevant=True,
            schedule_e_line=LINE_7, transaction_scope=None,
        )

        _copy_user_edits(old, new)

        assert (new.transaction_scope, new.category, new.tax_relevant) == ("personal", "maintenance", False)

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

        _copy_user_edits(old, new)

        assert (new.transaction_scope, new.category, new.tax_relevant, new.schedule_e_line) == (
            "business", "cleaning_expense", True, None,
        )

    @pytest.mark.parametrize(
        "old,new,expected",
        [
            # A person filed the old row: its vote decides.
            pytest.param(
                ("maintenance", "rental", True, LINE_7, PERSON_FILED_AT), ("maintenance", False, LINE_7),
                ("rental", "maintenance", True, LINE_7), id="person-true-beats-document-false",
            ),
            pytest.param(
                ("maintenance", "rental", False, LINE_7, PERSON_FILED_AT), ("maintenance", True, LINE_7),
                ("rental", "maintenance", False, LINE_7), id="person-false-beats-document-true",
            ),
            pytest.param(
                ("maintenance", "business", False, None, PERSON_FILED_AT), ("uncategorized", False, None),
                ("business", "maintenance", False, None), id="person-false-comes-with-their-category",
            ),
            pytest.param(
                ("maintenance", "rental", True, LINE_7, PERSON_FILED_AT), ("utilities", False, LINE_17),
                ("rental", "maintenance", True, LINE_7), id="person-category-and-vote-beat-the-documents",
            ),
            # The person's row has no vote (uncategorized): the document's counts.
            pytest.param(
                ("uncategorized", "rental", False, None, PERSON_FILED_AT), ("maintenance", True, LINE_7),
                ("rental", "maintenance", True, LINE_7), id="no-person-vote-document-decides",
            ),
            # Nobody filed the old row: the document's vote decides.
            pytest.param(
                ("maintenance", "rental", True, LINE_7, None), ("utilities", True, LINE_17),
                ("rental", "utilities", True, LINE_17), id="document-category-and-vote",
            ),
            pytest.param(
                ("maintenance", "rental", True, LINE_7, None), ("maintenance", False, LINE_7),
                ("rental", "maintenance", False, LINE_7), id="document-false-beats-unfiled-true",
            ),
            # The document has no vote (uncategorized): the old row's fills in.
            pytest.param(
                ("maintenance", "rental", False, LINE_7, None), ("uncategorized", False, None),
                ("rental", "maintenance", False, LINE_7), id="no-document-vote-old-row-decides",
            ),
            pytest.param(
                ("transfer", "rental", False, None, None), ("uncategorized", False, None),
                ("rental", "uncategorized", False, None), id="a-transfer-carries-nothing",
            ),
        ],
    )
    def test_whose_vote_decides(
        self, old: tuple[str, str, bool, str | None, datetime | None], new: tuple[str, bool, str | None],
        expected: tuple[str, str, bool, str | None],
    ) -> None:
        old_category, old_scope, old_tax_relevant, old_line, filed_at = old
        new_category, new_tax_relevant, new_line = new
        old_row = Transaction(
            category=old_category, transaction_type=transaction_type_for_category(old_category),
            tax_relevant=old_tax_relevant, schedule_e_line=old_line, transaction_scope=old_scope,
            filed_by_person_at=filed_at, tags=[old_category],
        )
        new_row = Transaction(
            category=new_category, transaction_type=transaction_type_for_category(new_category),
            tax_relevant=new_tax_relevant, schedule_e_line=new_line, transaction_scope=None, tags=[new_category],
        )

        _copy_user_edits(old_row, new_row)

        assert (new_row.transaction_scope, new_row.category, new_row.tax_relevant, new_row.schedule_e_line) == expected

    @pytest.mark.asyncio
    async def test_a_replace_on_the_owners_primary_residence_counts_the_expense(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        home = _home(test_org, test_user)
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
        assert (saved.property_id, saved.category, saved.tax_relevant, saved.schedule_e_line) == (
            home.id, "maintenance", True, LINE_7,
        )
