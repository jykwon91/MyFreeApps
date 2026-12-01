"""Personal-scope transactions never reach a rental figure, tax check or rental dashboard.

Every query that feeds rental finances reads its rows through
``rental_finance_filters``; each test pairs an approved personal row (which
must stay out) with a rental or business row (which must still count).
"""
from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.spending_category_enums import (
    TRANSACTION_SCOPE_BUSINESS,
    TRANSACTION_SCOPE_PERSONAL,
    TRANSACTION_SCOPE_RENTAL,
)
from app.models.organization.organization import Organization
from app.models.properties.property import Property, PropertyType
from app.models.tax.tax_return import TaxReturn
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories import transaction_repo
from app.repositories.analytics import utility_trends_repo
from app.repositories.transactions import summary_repo
from app.repositories.transactions.counted_filters import rental_finance_filters
from app.services.tax import discrepancy_scanner_service
from app.services.tax.tax_validation import general_rules, rental_rules

pytestmark = pytest.mark.asyncio

TAX_YEAR = 2025


def _txn(
    org_id: uuid.UUID,
    user_id: uuid.UUID,
    *,
    scope: str = TRANSACTION_SCOPE_RENTAL,
    property_id: uuid.UUID | None = None,
    category: str = "maintenance",
    transaction_type: str = "expense",
    amount: Decimal = Decimal("100.00"),
    vendor: str | None = "Acme Co",
    transaction_date: date = date(2025, 6, 15),
    sub_category: str | None = None,
    status: str = "approved",
) -> Transaction:
    return Transaction(
        id=uuid.uuid4(),
        organization_id=org_id,
        user_id=user_id,
        property_id=property_id,
        vendor=vendor,
        normalized_vendor=vendor.lower() if vendor else None,
        amount=amount,
        transaction_date=transaction_date,
        tax_year=transaction_date.year,
        transaction_type=transaction_type,
        category=category,
        sub_category=sub_category,
        transaction_scope=scope,
        status=status,
        tags=[category],
    )


async def _property(db: AsyncSession, org: Organization, user: User, name: str) -> Property:
    prop = Property(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, name=name, type=PropertyType.SHORT_TERM,
    )
    db.add(prop)
    await db.flush()
    return prop


class TestRentalFinanceFilters:
    async def test_keeps_rental_and_business_drops_personal_and_transfers(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        rental = _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_RENTAL)
        business = _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_BUSINESS)
        personal = _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL)
        transfer = _txn(test_org.id, test_user.id, transaction_type="transfer", category="transfer")
        pending = _txn(test_org.id, test_user.id, status="pending")
        other_org = Organization(id=uuid.uuid4(), name="Other", created_by=test_user.id)
        db.add(other_org)
        await db.flush()
        other_org_row = _txn(other_org.id, test_user.id)
        deleted = _txn(test_org.id, test_user.id)
        deleted.deleted_at = datetime.now(timezone.utc)
        db.add_all([rental, business, personal, transfer, pending, other_org_row, deleted])
        await db.commit()

        rows = (await db.execute(
            select(Transaction.id).where(*rental_finance_filters(test_org.id))
        )).scalars().all()

        assert set(rows) == {rental.id, business.id}


class TestSummaryByProperty:
    async def test_personal_income_with_property_is_not_counted(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        prop = await _property(db, test_org, test_user, "Rental A")
        db.add_all([
            _txn(test_org.id, test_user.id, property_id=prop.id, transaction_type="income",
                 category="rental_revenue", amount=Decimal("200.00")),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, property_id=prop.id,
                 transaction_type="income", category="rental_revenue", amount=Decimal("999.00")),
        ])
        await db.commit()

        rows = await transaction_repo.summary_by_property(db, test_org.id, tax_year=TAX_YEAR)

        assert [(r.property_id, r.total_amount) for r in rows] == [(prop.id, Decimal("200.00"))]

    async def test_personal_only_income_does_not_hide_missing_income(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        prop = await _property(db, test_org, test_user, "Rental A")
        db.add(_txn(
            test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, property_id=prop.id,
            transaction_type="income", category="rental_revenue",
        ))
        await db.commit()

        assert await transaction_repo.summary_by_property(db, test_org.id, tax_year=TAX_YEAR) == []

    async def test_business_income_still_counts(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        prop = await _property(db, test_org, test_user, "Rental A")
        db.add(_txn(
            test_org.id, test_user.id, scope=TRANSACTION_SCOPE_BUSINESS, property_id=prop.id,
            transaction_type="income", category="rental_revenue", amount=Decimal("75.00"),
        ))
        await db.commit()

        rows = await transaction_repo.summary_by_property(db, test_org.id, tax_year=TAX_YEAR)

        assert [r.total_amount for r in rows] == [Decimal("75.00")]


class TestCountByCategory:
    async def test_personal_rows_are_not_counted(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        db.add_all([
            _txn(test_org.id, test_user.id, category="uncategorized"),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_BUSINESS, category="uncategorized"),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, category="uncategorized"),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, category="uncategorized"),
        ])
        await db.commit()

        count = await transaction_repo.count_by_category(db, test_org.id, TAX_YEAR, "uncategorized")

        assert count == 2


class TestDistinctVendorsByCategory:
    async def test_personal_vendors_are_left_out(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        db.add_all([
            _txn(test_org.id, test_user.id, category="management_fee", vendor="Rental Manager"),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL,
                 category="management_fee", vendor="Personal Payee"),
        ])
        await db.commit()

        vendors = await transaction_repo.distinct_vendors_by_category(
            db, test_org.id, TAX_YEAR, "management_fee",
        )

        assert vendors == ["Rental Manager"]


class TestDistinctPropertyIdsByCategory:
    async def test_personal_rows_with_a_leftover_property_are_left_out(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        rental_prop = await _property(db, test_org, test_user, "Rental A")
        other_prop = await _property(db, test_org, test_user, "Home")
        db.add_all([
            _txn(test_org.id, test_user.id, property_id=rental_prop.id, category="mortgage_interest"),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL,
                 property_id=other_prop.id, category="mortgage_interest"),
        ])
        await db.commit()

        ids = await transaction_repo.distinct_property_ids_by_category(
            db, test_org.id, TAX_YEAR, "mortgage_interest",
        )

        assert ids == [rental_prop.id]


class TestRule18UncategorizedWarning:
    async def test_no_warning_for_approved_personal_uncategorized_rows(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        db.add(_txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, category="uncategorized"))
        await db.commit()
        tax_return = TaxReturn(
            id=uuid.uuid4(), organization_id=test_org.id, tax_year=TAX_YEAR, filing_status="single",
        )

        results = await general_rules._validate_uncategorized_transactions(db, tax_return)

        assert results == []

    async def test_still_warns_for_rental_uncategorized_rows(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        db.add_all([
            _txn(test_org.id, test_user.id, category="uncategorized"),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, category="uncategorized"),
        ])
        await db.commit()
        tax_return = TaxReturn(
            id=uuid.uuid4(), organization_id=test_org.id, tax_year=TAX_YEAR, filing_status="single",
        )

        results = await general_rules._validate_uncategorized_transactions(db, tax_return)

        assert len(results) == 1
        assert "1 approved transaction(s)" in results[0].message


class TestListForDuplicateScan:
    async def test_personal_rows_are_left_out(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        rental = _txn(test_org.id, test_user.id)
        personal = _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL)
        db.add_all([rental, personal])
        await db.commit()

        rows = await transaction_repo.list_for_duplicate_scan(db, test_org.id, TAX_YEAR)

        assert [r.id for r in rows] == [rental.id]


class TestDuplicateScanMatrix:
    """Which same-vendor, same-amount pairs within 14 days the tax report flags."""

    async def _flagged(self, db: AsyncSession, org: Organization) -> int:
        items = await discrepancy_scanner_service._scan_duplicates(db, org.id, TAX_YEAR)
        return len(items)

    async def test_rental_pair_on_same_property_is_flagged(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        prop = await _property(db, test_org, test_user, "Rental A")
        db.add_all([
            _txn(test_org.id, test_user.id, property_id=prop.id, transaction_date=date(2025, 6, 1)),
            _txn(test_org.id, test_user.id, property_id=prop.id, transaction_date=date(2025, 6, 5)),
        ])
        await db.commit()

        assert await self._flagged(db, test_org) == 1

    async def test_rental_pair_on_different_properties_is_not_flagged(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        prop_a = await _property(db, test_org, test_user, "Rental A")
        prop_b = await _property(db, test_org, test_user, "Rental B")
        db.add_all([
            _txn(test_org.id, test_user.id, property_id=prop_a.id, transaction_date=date(2025, 6, 1)),
            _txn(test_org.id, test_user.id, property_id=prop_b.id, transaction_date=date(2025, 6, 5)),
        ])
        await db.commit()

        assert await self._flagged(db, test_org) == 0

    async def test_personal_pair_with_no_property_is_not_flagged(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        db.add_all([
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, transaction_date=date(2025, 6, 1)),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, transaction_date=date(2025, 6, 5)),
        ])
        await db.commit()

        assert await self._flagged(db, test_org) == 0

    async def test_personal_next_to_rental_with_no_property_is_not_flagged(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        db.add_all([
            _txn(test_org.id, test_user.id, transaction_date=date(2025, 6, 1)),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, transaction_date=date(2025, 6, 5)),
        ])
        await db.commit()

        assert await self._flagged(db, test_org) == 0

    async def test_personal_with_leftover_property_next_to_rental_is_not_flagged(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        prop = await _property(db, test_org, test_user, "Rental A")
        db.add_all([
            _txn(test_org.id, test_user.id, property_id=prop.id, transaction_date=date(2025, 6, 1)),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL,
                 property_id=prop.id, transaction_date=date(2025, 6, 5)),
        ])
        await db.commit()

        assert await self._flagged(db, test_org) == 0

    async def test_business_pair_is_flagged(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        db.add_all([
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_BUSINESS, transaction_date=date(2025, 6, 1)),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_BUSINESS, transaction_date=date(2025, 6, 5)),
        ])
        await db.commit()

        assert await self._flagged(db, test_org) == 1


    async def test_rental_next_to_business_on_the_same_property_is_flagged(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        prop = await _property(db, test_org, test_user, "Rental A")
        db.add_all([
            _txn(test_org.id, test_user.id, property_id=prop.id, transaction_date=date(2025, 6, 1)),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_BUSINESS,
                 property_id=prop.id, transaction_date=date(2025, 6, 5)),
        ])
        await db.commit()

        assert await self._flagged(db, test_org) == 1

    async def test_transfer_pair_is_not_flagged(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        # Transfers can't be tax-relevant; find_duplicate_pairs still catches them on the review screen.
        db.add_all([
            _txn(test_org.id, test_user.id, transaction_type="transfer", category="transfer", transaction_date=date(2025, 6, 1)),
            _txn(test_org.id, test_user.id, transaction_type="transfer", category="transfer", transaction_date=date(2025, 6, 5)),
        ])
        await db.commit()

        assert await self._flagged(db, test_org) == 0

    async def test_approved_next_to_pending_is_not_flagged(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        db.add_all([
            _txn(test_org.id, test_user.id, transaction_date=date(2025, 6, 1)),
            _txn(test_org.id, test_user.id, status="pending", transaction_date=date(2025, 6, 5)),
        ])
        await db.commit()

        assert await self._flagged(db, test_org) == 0


class TestRule10AndRule18ReadTheSameRowsForCountAndTotal:
    async def test_uncategorized_total_covers_the_counted_rows_even_when_not_tax_relevant(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        irrelevant = _txn(test_org.id, test_user.id, category="uncategorized", amount=Decimal("40.00"))
        irrelevant.tax_relevant = False
        db.add_all([
            irrelevant,
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, category="uncategorized", amount=Decimal("999.00")),
        ])
        await db.commit()
        tax_return = TaxReturn(id=uuid.uuid4(), organization_id=test_org.id, tax_year=TAX_YEAR, filing_status="single")

        results = await general_rules._validate_uncategorized_transactions(db, tax_return)

        assert len(results) == 1
        assert "1 approved transaction(s) totaling $40.00" in results[0].message

    async def test_security_deposit_total_covers_the_counted_rows_even_when_not_tax_relevant(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        deposit = _txn(
            test_org.id, test_user.id, category="security_deposit", transaction_type="income", amount=Decimal("2000.00"),
        )
        deposit.tax_relevant = False
        db.add_all([
            deposit,
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL,
                 category="security_deposit", transaction_type="income", amount=Decimal("500.00")),
        ])
        await db.commit()
        tax_return = TaxReturn(id=uuid.uuid4(), organization_id=test_org.id, tax_year=TAX_YEAR, filing_status="single")

        results = await rental_rules._validate_security_deposits(db, tax_return)

        assert len(results) == 1
        assert "1 security deposit transaction(s) totaling $2,000.00" in results[0].message


class TestUtilityTrends:
    async def test_personal_utilities_are_left_out_of_trends_and_summary(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        prop = await _property(db, test_org, test_user, "Rental A")
        db.add_all([
            _txn(test_org.id, test_user.id, property_id=prop.id, category="utilities",
                 sub_category="electricity", amount=Decimal("120.00")),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_BUSINESS, category="utilities",
                 sub_category="electricity", amount=Decimal("30.00")),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, category="utilities",
                 sub_category="electricity", amount=Decimal("500.00")),
        ])
        await db.commit()

        trends = await utility_trends_repo.get_utility_trends(db, test_org.id)
        summary = await utility_trends_repo.get_utility_summary(db, test_org.id)

        assert sum(Decimal(str(r.total)) for r in trends) == Decimal("150.00")
        assert sum(Decimal(str(r.total)) for r in summary) == Decimal("150.00")


class TestDashboardFiguresShareTheRule:
    async def test_summary_repo_still_leaves_out_personal(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        db.add_all([
            _txn(test_org.id, test_user.id, amount=Decimal("200.00")),
            _txn(test_org.id, test_user.id, scope=TRANSACTION_SCOPE_PERSONAL, amount=Decimal("500.00")),
        ])
        await db.commit()

        rows = await summary_repo.txn_sum_by_category(db, test_org.id)

        assert sum(Decimal(str(r.total)) for r in rows) == Decimal("200.00")
