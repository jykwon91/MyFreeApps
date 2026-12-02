"""A row moved between rental, business and personal is refiled as much as one whose category changed.

Each scope has its own tax rules: only a rental row has a Schedule E line, and
a personal row counts nowhere. A scope change that left ``tax_relevant`` and
the line as they were kept a rental line on a business row, or left a business
row without the rental line it needs once it is filed as rental. Where only the
scope moves, the row's own ``tax_relevant`` still decides: a False someone
chose survives the move, one that personal forced does not.
"""
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tags import CATEGORY_TO_SCHEDULE_E, transaction_type_for_category
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories.classification import classification_rule_repo
from app.schemas.classification.rule_filing import RuleFiling
from app.services.classification import rule_actions
from app.services.transactions.rent_payment_rules import file_as_rent
from tests.test_category_tax_fields import LINE_7, _patch_row, _row, _seed

RENT_LINE = CATEGORY_TO_SCHEDULE_E["rental_revenue"]


class TestEditorScopeChange:
    @pytest.mark.asyncio
    async def test_a_rental_row_moved_to_business_loses_its_line(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, category="cleaning_expense", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, txn)

        updated = await _patch_row(db, test_org, test_user, txn, {"transaction_scope": "business"})

        assert (updated.transaction_scope, updated.tax_relevant, updated.schedule_e_line) == ("business", True, None)

    @pytest.mark.asyncio
    async def test_a_personal_row_moved_to_business_counts(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, category="utilities", transaction_scope="personal")
        await _seed(db, txn)

        updated = await _patch_row(db, test_org, test_user, txn, {"transaction_scope": "business"})

        assert (updated.transaction_scope, updated.tax_relevant, updated.schedule_e_line) == ("business", True, None)

    @pytest.mark.asyncio
    async def test_a_business_row_moved_to_rental_takes_the_categorys_line(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(
            test_org, test_user, category="cleaning_expense", transaction_scope="business",
            tax_relevant=True, schedule_e_line=None,
        )
        await _seed(db, txn)

        updated = await _patch_row(db, test_org, test_user, txn, {"transaction_scope": "rental"})

        assert (updated.tax_relevant, updated.schedule_e_line) == (True, LINE_7)

    @pytest.mark.asyncio
    async def test_a_tax_relevant_sent_with_the_scope_wins(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, category="cleaning_expense", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, txn)

        updated = await _patch_row(
            db, test_org, test_user, txn, {"transaction_scope": "business", "tax_relevant": False},
        )

        assert (updated.transaction_scope, updated.tax_relevant, updated.schedule_e_line) == (
            "business", False, None,
        )

    @pytest.mark.asyncio
    async def test_an_edit_that_keeps_the_scope_keeps_a_deliberate_exclusion(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, category="cleaning_expense", tax_relevant=False, schedule_e_line=LINE_7)
        await _seed(db, txn)

        updated = await _patch_row(db, test_org, test_user, txn, {"transaction_scope": "rental"})

        assert (updated.tax_relevant, updated.schedule_e_line) == (False, LINE_7)

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "from_scope,line,to_scope,expected_line",
        [("rental", LINE_7, "business", None), ("business", None, "rental", LINE_7)],
    )
    async def test_a_chosen_exclusion_survives_a_move_between_rental_and_business(
        self, db: AsyncSession, test_user: User, test_org: Organization,
        from_scope: str, line: str | None, to_scope: str, expected_line: str | None,
    ) -> None:
        txn = _row(
            test_org, test_user, category="maintenance", transaction_scope=from_scope,
            tax_relevant=False, schedule_e_line=line,
        )
        await _seed(db, txn)

        updated = await _patch_row(db, test_org, test_user, txn, {"transaction_scope": to_scope})

        assert (updated.transaction_scope, updated.tax_relevant, updated.schedule_e_line) == (
            to_scope, False, expected_line,
        )


class TestPayeeRuleScopeChange:
    @pytest.mark.asyncio
    async def test_a_rule_that_only_moves_the_scope_keeps_a_chosen_exclusion(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, category="cleaning_expense", tax_relevant=False, schedule_e_line=LINE_7)
        await _seed(db, txn)
        rule = await classification_rule_repo.upsert_rule(
            db, organization_id=test_org.id, match_type="vendor", pattern="Acme Cleaners",
            category="cleaning_expense", created_by=test_user.id, source="manual", property_id=None,
            filing=RuleFiling(transaction_scope="business", split_property_ids=[]),
        )

        assert await rule_actions.file_by_rule(db, txn, rule) is True

        assert (txn.transaction_scope, txn.tax_relevant, txn.schedule_e_line) == ("business", False, None)

    @pytest.mark.asyncio
    async def test_a_rule_that_files_a_rental_row_as_business_takes_its_line_off(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        txn = _row(test_org, test_user, category="cleaning_expense", tax_relevant=True, schedule_e_line=LINE_7)
        await _seed(db, txn)
        rule = await classification_rule_repo.upsert_rule(
            db, organization_id=test_org.id, match_type="vendor", pattern="Acme Cleaners",
            category="cleaning_expense", created_by=test_user.id, source="manual", property_id=None,
            filing=RuleFiling(transaction_scope="business", split_property_ids=[]),
        )

        assert await rule_actions.file_by_rule(db, txn, rule) is True

        assert (txn.transaction_scope, txn.tax_relevant, txn.schedule_e_line) == ("business", True, None)


class TestFiledAsRent:
    @pytest.mark.parametrize("scope", ["business", "personal"])
    def test_a_row_from_another_scope_takes_rents_line(self, scope: str) -> None:
        txn = Transaction(
            category="business_income", transaction_type="income", transaction_scope=scope,
            tax_relevant=scope == "business", schedule_e_line=None, tags=["business_income"],
        )

        file_as_rent(txn)

        assert (txn.transaction_scope, txn.category, txn.tax_relevant, txn.schedule_e_line) == (
            "rental", "rental_revenue", True, RENT_LINE,
        )

    @pytest.mark.parametrize(
        "category,scope,tax_relevant,line,expected",
        [
            # Rent already filed on business still belongs on Schedule E.
            ("rental_revenue", "business", True, None, ("rental", True, RENT_LINE)),
            ("rental_revenue", "business", False, None, ("rental", False, RENT_LINE)),
            ("uncategorized", "business", False, None, ("rental", True, RENT_LINE)),
            # Personal forced the False, which nobody chose.
            ("rental_revenue", "personal", False, None, ("rental", True, RENT_LINE)),
            # Rent already filed on rental keeps how it was filed.
            ("rental_revenue", "rental", False, RENT_LINE, ("rental", False, RENT_LINE)),
            # A new category derives afresh.
            ("maintenance", "rental", False, LINE_7, ("rental", True, RENT_LINE)),
        ],
    )
    def test_filing_as_rent(
        self, category: str, scope: str, tax_relevant: bool, line: str | None,
        expected: tuple[str, bool, str | None],
    ) -> None:
        txn = Transaction(
            category=category, transaction_type=transaction_type_for_category(category), transaction_scope=scope,
            tax_relevant=tax_relevant, schedule_e_line=line, tags=[category],
        )

        file_as_rent(txn)

        assert (txn.category, (txn.transaction_scope, txn.tax_relevant, txn.schedule_e_line)) == (
            "rental_revenue", expected,
        )
