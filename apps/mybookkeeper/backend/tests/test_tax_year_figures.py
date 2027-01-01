"""The yearly IRS figures behind the tax checks: right for each year, and never quietly missing.

2025 still had the amounts from before the July 2025 law changed them, and 2026
had none, which turned those checks off without saying so.
"""
import uuid
from contextlib import asynccontextmanager
from decimal import Decimal
from unittest.mock import patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import tax_constants
from app.models.organization.organization import Organization
from app.models.tax.tax_form_field import TaxFormField
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.tax.tax_return import TaxReturn
from app.services.tax import tax_validation_service
from app.services.tax.tax_validation._types import ValidationResult, estimate_tax_liability, index_fields
from app.services.tax.tax_validation.deduction_rules import _validate_salt_cap

_FILING_STATUSES = {"single", "married_filing_jointly", "married_filing_separately", "head_of_household"}
_TABLES_BY_STATUS = (
    tax_constants.STANDARD_DEDUCTION,
    tax_constants.QBI_PHASEOUT_START,
    tax_constants.SALT_CAP,
    tax_constants.SALT_CAP_PHASEDOWN_START,
    tax_constants.TAX_BRACKETS,
)


@pytest.mark.parametrize(("year", "status", "amount"), [
    (2024, "single", "14600"),
    (2025, "single", "15750"),
    (2025, "married_filing_jointly", "31500"),
    (2025, "head_of_household", "23625"),
    (2026, "single", "16100"),
    (2026, "married_filing_jointly", "32200"),
    (2026, "head_of_household", "24150"),
])
def test_standard_deduction(year: int, status: str, amount: str) -> None:
    assert tax_constants.STANDARD_DEDUCTION[year][status] == Decimal(amount)


@pytest.mark.parametrize("year", [2025, 2026])
def test_every_table_covers_every_filing_status(year: int) -> None:
    for table in _TABLES_BY_STATUS:
        assert set(table[year]) == _FILING_STATUSES
    assert year in tax_constants.SE_TAX_WAGE_BASE


@pytest.mark.parametrize(("status", "income", "tax"), [
    # Rev. Proc. 2025-32's own "the tax is" amounts at the top of a bracket.
    ("single", "640600", "192979.25"),
    ("married_filing_jointly", "768700", "206583.50"),
    ("married_filing_separately", "384350", "103291.75"),
    ("head_of_household", "640600", "191171.00"),
])
def test_2026_brackets_match_the_irs_tables(status: str, income: str, tax: str) -> None:
    assert estimate_tax_liability(2026, status, Decimal(income)) == Decimal(tax)


async def _results(
    db: AsyncSession, org: Organization, tax_year: int, forms: dict[str, dict[str, str]],
) -> list[ValidationResult]:
    tax_return = TaxReturn(id=uuid.uuid4(), organization_id=org.id, tax_year=tax_year, filing_status="single")
    db.add(tax_return)
    await db.flush()
    for form_name, fields in forms.items():
        instance = TaxFormInstance(
            id=uuid.uuid4(), tax_return_id=tax_return.id, form_name=form_name, source_type="manual",
        )
        db.add(instance)
        await db.flush()
        db.add_all([
            TaxFormField(form_instance_id=instance.id, field_id=f, field_label=f, value_numeric=Decimal(v))
            for f, v in fields.items()
        ])
    await db.commit()

    @asynccontextmanager
    async def _fake():
        yield db

    with patch("app.services.tax.tax_validation.AsyncSessionLocal", _fake):
        return await tax_validation_service.validate(org.id, tax_return.id)


async def test_a_2026_rental_profit_still_gets_the_business_income_deduction_hint(
    db: AsyncSession, test_org: Organization,
) -> None:
    results = await _results(db, test_org, 2026, {"schedule_e": {"line_26": "30000"}})

    assert any("QBI deduction" in r.message for r in results)


@pytest.mark.parametrize(("year", "taxes", "flagged"), [
    (2024, "15000", True), (2025, "15000", False), (2025, "40001", True), (2026, "40400", False), (2026, "40401", True),
])
async def test_state_tax_cap_follows_the_year(
    db: AsyncSession, test_org: Organization, year: int, taxes: str, flagged: bool,
) -> None:
    results = await _results(db, test_org, year, {"schedule_a": {"line_5d": taxes}})

    assert any(r.field_id == "line_5d" and r.severity == "error" for r in results) is flagged


async def test_a_year_without_figures_says_which_checks_were_skipped(
    db: AsyncSession, test_org: Organization,
) -> None:
    year = max(tax_constants.STANDARD_DEDUCTION) + 1

    results = await _results(db, test_org, year, {"schedule_e": {"line_26": "30000"}})

    [notice] = [r for r in results if f"IRS figures for {year}" in r.message]
    assert notice.severity == "warning"


async def test_a_year_with_figures_has_no_such_notice(db: AsyncSession, test_org: Organization) -> None:
    results = await _results(db, test_org, 2026, {"schedule_e": {"line_26": "30000"}})

    assert not [r for r in results if "IRS figures" in r.message]


@pytest.mark.parametrize(("year", "status", "start"), [
    (2025, "single", "$500,000"),
    (2025, "married_filing_separately", "$250,000"),
    (2026, "married_filing_jointly", "$505,000"),
    (2026, "married_filing_separately", "$252,500"),
])
def test_the_salt_cap_note_gives_the_income_it_shrinks_from(year: int, status: str, start: str) -> None:
    """26 U.S.C. 164(b)(7): half as much for a married person filing separately."""
    form = TaxFormInstance(form_name="schedule_a", source_type="manual")
    form.fields = [TaxFormField(field_id="line_5d", field_label="Total", value_numeric=Decimal("90000"))]
    [result] = _validate_salt_cap(year, status, index_fields([form]))
    assert f"income is over {start}." in result.message
