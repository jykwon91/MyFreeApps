"""Schedule C: one form per business, kept current, and carried to Schedule SE, Schedule 1 and the 1040."""
import uuid
from contextlib import asynccontextmanager
from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.organization.activity import Activity
from app.models.organization.organization import Organization
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.tax.tax_return import TaxReturn
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories import tax_return_repo
from app.services.tax import tax_recompute_service


@pytest.fixture(autouse=True)
def _same_session(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    @asynccontextmanager
    async def _fake():
        yield db

    monkeypatch.setattr("app.services.tax.tax_recompute_service.unit_of_work", _fake)
    monkeypatch.setattr("app.services.tax.tax_validation.unit_of_work", _fake)


def _business(org: Organization, label: str) -> Activity:
    return Activity(
        id=uuid.uuid4(), organization_id=org.id, activity_type="self_employment",
        label=label, tax_form="schedule_c", is_active=True,
    )


def _transaction(org: Organization, user: User, business: Activity, category: str, amount: str) -> Transaction:
    return Transaction(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, activity_id=business.id,
        transaction_date=date(2025, 6, 15), tax_year=2025, amount=Decimal(amount), category=category,
        transaction_type="income" if category == "business_income" else "expense",
        status="approved", tax_relevant=True,
    )


@pytest.fixture
async def tax_return(db: AsyncSession, test_org: Organization) -> TaxReturn:
    row = TaxReturn(id=uuid.uuid4(), organization_id=test_org.id, tax_year=2025, filing_status="single")
    db.add(row)
    await db.flush()
    return row


async def _recompute(db: AsyncSession, tax_return: TaxReturn) -> None:
    await db.commit()
    await tax_recompute_service.recompute(tax_return.organization_id, tax_return.id)
    await db.commit()


async def _forms(db: AsyncSession, tax_return: TaxReturn, name: str) -> dict[str | None, dict[str, Decimal | None]]:
    rows: list[TaxFormInstance] = list(await tax_return_repo.get_form_instances(db, tax_return.id, name))
    for row in rows:
        await db.refresh(row, ["fields"])
    return {r.instance_label: {f.field_id: f.value_numeric for f in r.fields} for r in rows}


async def test_each_business_gets_its_own_form(
    db: AsyncSession, test_user: User, test_org: Organization, tax_return: TaxReturn,
) -> None:
    photos, tutoring = _business(test_org, "Photos"), _business(test_org, "Tutoring")
    db.add_all([photos, tutoring])
    await db.flush()
    db.add_all([
        _transaction(test_org, test_user, photos, "business_income", "9000.00"),
        _transaction(test_org, test_user, photos, "supplies", "1000.00"),
        _transaction(test_org, test_user, tutoring, "business_income", "2000.00"),
    ])

    await _recompute(db, tax_return)
    await _recompute(db, tax_return)

    forms = await _forms(db, tax_return, "schedule_c")
    assert set(forms) == {"Photos", "Tutoring"}
    assert forms["Photos"]["line_29_net_profit"] == Decimal("8000.00")
    assert forms["Tutoring"]["line_29_net_profit"] == Decimal("2000.00")
    assert "line_22" not in forms["Tutoring"]
    [self_employment] = (await _forms(db, tax_return, "schedule_se")).values()
    assert self_employment["net_earnings"] == Decimal("9235.00")


async def test_business_profit_reaches_the_1040_with_rental_income(
    db: AsyncSession, test_user: User, test_org: Organization, tax_return: TaxReturn,
) -> None:
    business = _business(test_org, "Photos")
    db.add(business)
    await db.flush()
    db.add(_transaction(test_org, test_user, business, "business_income", "9000.00"))

    await _recompute(db, tax_return)

    [schedule_1] = (await _forms(db, tax_return, "schedule_1")).values()
    assert schedule_1["line_3"] == Decimal("9000.00")
    assert schedule_1["line_10"] == Decimal("9000.00")
    [form_1040] = (await _forms(db, tax_return, "1040")).values()
    assert form_1040["line_8"] == Decimal("9000.00")


async def test_a_removed_transaction_leaves_nothing_behind(
    db: AsyncSession, test_user: User, test_org: Organization, tax_return: TaxReturn,
) -> None:
    business = _business(test_org, "Photos")
    db.add(business)
    await db.flush()
    income = _transaction(test_org, test_user, business, "business_income", "9000.00")
    supplies = _transaction(test_org, test_user, business, "supplies", "1000.00")
    db.add_all([income, supplies])
    await _recompute(db, tax_return)

    await db.delete(supplies)
    await _recompute(db, tax_return)
    lines = (await _forms(db, tax_return, "schedule_c"))["Photos"]
    assert lines["line_22"] == Decimal("0")
    assert lines["line_29_net_profit"] == Decimal("9000.00")

    await db.delete(income)
    await _recompute(db, tax_return)
    assert (await _forms(db, tax_return, "schedule_c"))["Photos"]["line_29_net_profit"] == Decimal("0")
    [self_employment] = (await _forms(db, tax_return, "schedule_se")).values()
    assert self_employment["se_tax"] == Decimal("0")
    [form_1040] = (await _forms(db, tax_return, "1040")).values()
    assert form_1040["line_8"] == Decimal("0")


async def test_a_corrected_line_carries_to_net_profit(
    db: AsyncSession, test_user: User, test_org: Organization, tax_return: TaxReturn,
) -> None:
    business = _business(test_org, "Photos")
    db.add(business)
    await db.flush()
    db.add_all([
        _transaction(test_org, test_user, business, "business_income", "9000.00"),
        _transaction(test_org, test_user, business, "supplies", "1000.00"),
    ])
    await _recompute(db, tax_return)
    [form] = await tax_return_repo.get_form_instances(db, tax_return.id, "schedule_c")
    supplies = next(f for f in form.fields if f.field_id == "line_22")
    supplies.value_numeric, supplies.is_overridden = Decimal("400.00"), True

    await _recompute(db, tax_return)

    lines = (await _forms(db, tax_return, "schedule_c"))["Photos"]
    assert lines["line_28_total_expenses"] == Decimal("400.00")
    assert lines["line_29_net_profit"] == Decimal("8600.00")


async def test_half_of_meals_is_deducted(
    db: AsyncSession, test_user: User, test_org: Organization, tax_return: TaxReturn,
) -> None:
    business = _business(test_org, "Photos")
    db.add(business)
    await db.flush()
    db.add_all([
        _transaction(test_org, test_user, business, "business_income", "1000.00"),
        _transaction(test_org, test_user, business, "meals", "200.01"),
    ])

    await _recompute(db, tax_return)

    lines = (await _forms(db, tax_return, "schedule_c"))["Photos"]
    assert lines["line_24b"] == Decimal("100.01")
    assert lines["line_29_net_profit"] == Decimal("899.99")
