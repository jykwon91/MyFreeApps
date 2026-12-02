"""A row moved between rental, business and personal is refiled as much as one whose category changed.

Each scope has its own tax rules: only a rental row has a Schedule E line, and
an expense on the owner's home counts as a business expense (Schedule C) but not
as a rental one. A scope change that left ``tax_relevant`` and the line as they
were kept a rental line on a business row, or kept a home expense out of the
business totals.
"""
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tags import CATEGORY_TO_SCHEDULE_E
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories.classification import classification_rule_repo
from app.schemas.classification.rule_filing import RuleFiling
from app.services.classification import rule_actions
from app.services.transactions.rent_payment_rules import file_as_rent
from tests.test_category_tax_fields import HOME, LINE_7, _house, _patch_row, _row, _seed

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
    async def test_a_home_expense_moved_to_business_counts(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        home = _house(test_org, test_user, HOME)
        txn = _row(test_org, test_user, property_id=home.id, category="utilities", schedule_e_line=None)
        await _seed(db, home, txn)

        updated = await _patch_row(db, test_org, test_user, txn, {"transaction_scope": "business"})

        assert (updated.property_id, updated.tax_relevant, updated.schedule_e_line) == (home.id, True, None)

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


class TestPayeeRuleScopeChange:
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

        classifications = await rule_actions.landing_classifications(db, rule, [txn])
        assert await rule_actions.file_by_rule(db, txn, rule, classifications) is True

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
