"""The 1040 and Schedules B and 1 add up what the source forms say now, not what they once said."""
import uuid
from contextlib import asynccontextmanager
from decimal import Decimal

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.organization.organization import Organization
from app.models.tax.tax_form_field import TaxFormField
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.tax.tax_return import TaxReturn
from app.repositories import tax_return_repo
from app.services.tax import tax_recompute_service

Lines = dict[str, dict[str, Decimal | None]]


@pytest.fixture(autouse=True)
def _same_session(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    @asynccontextmanager
    async def _fake():
        yield db

    monkeypatch.setattr("app.services.tax.tax_recompute_service.unit_of_work", _fake)
    monkeypatch.setattr("app.services.tax.tax_validation.unit_of_work", _fake)


async def _return(db: AsyncSession, org: Organization) -> TaxReturn:
    tax_return = TaxReturn(id=uuid.uuid4(), organization_id=org.id, tax_year=2025, filing_status="single")
    db.add(tax_return)
    await db.flush()
    return tax_return


async def _form(db: AsyncSession, tax_return: TaxReturn, name: str, **fields: str) -> TaxFormInstance:
    instance = TaxFormInstance(
        id=uuid.uuid4(), tax_return_id=tax_return.id, form_name=name, source_type="extracted",
    )
    db.add(instance)
    await db.flush()
    db.add_all([
        TaxFormField(form_instance_id=instance.id, field_id=f, field_label=f, value_numeric=Decimal(v))
        for f, v in fields.items()
    ])
    await db.flush()
    return instance


async def _recompute(db: AsyncSession, tax_return: TaxReturn) -> Lines:
    org_id, return_id = tax_return.organization_id, tax_return.id
    await tax_recompute_service.recompute(org_id, return_id)
    await db.commit()
    db.expire_all()
    lines: Lines = {}
    for instance in await tax_return_repo.get_all_form_instances(db, return_id):
        if instance.source_type == "computed":
            lines.setdefault(instance.form_name, {}).update({f.field_id: f.value_numeric for f in instance.fields})
    return lines


@pytest.mark.parametrize(("form", "box", "targets"), [
    ("w2", "box_1", [("1040", "line_1a")]),
    ("w2", "box_2", [("1040", "line_25a")]),
    ("1099_int", "box_1", [("schedule_b", "line_4"), ("1040", "line_2b")]),
    ("1099_div", "box_1a", [("schedule_b", "line_6"), ("1040", "line_3b")]),
])
async def test_a_total_goes_back_to_zero_when_its_last_form_is_removed(
    db: AsyncSession, test_org: Organization, form: str, box: str, targets: list[tuple[str, str]],
) -> None:
    tax_return = await _return(db, test_org)
    source = await _form(db, tax_return, form, **{box: "5000.00"})
    before = await _recompute(db, tax_return)
    assert [before[f][line] for f, line in targets] == [Decimal("5000.00")] * len(targets)

    await db.refresh(source)
    await db.delete(source)
    await db.commit()
    await db.refresh(tax_return)
    after = await _recompute(db, tax_return)

    assert [after[f][line] for f, line in targets] == [Decimal("0")] * len(targets)


async def test_lines_with_nothing_behind_them_are_not_added(db: AsyncSession, test_org: Organization) -> None:
    tax_return = await _return(db, test_org)
    await _form(db, tax_return, "w2", box_1="100.00")

    assert await _recompute(db, tax_return) == {"1040": {"line_1a": Decimal("100.00")}}


async def test_treasury_interest_is_taxable_interest(db: AsyncSession, test_org: Organization) -> None:
    """A 1099-INT reports it in box 3, and not in box 1. Box 8 (tax-exempt) stays out."""
    tax_return = await _return(db, test_org)
    await _form(db, tax_return, "1099_int", box_1="10.00", box_3="900.00", box_8="77.00")

    lines = await _recompute(db, tax_return)

    assert lines["schedule_b"]["line_4"] == Decimal("910.00")
    assert lines["1040"]["line_2b"] == Decimal("910.00")


async def test_a_corrected_schedule_1_line_carries_to_its_total(
    db: AsyncSession, test_org: Organization,
) -> None:
    tax_return = await _return(db, test_org)
    await _form(db, tax_return, "schedule_e", line_26="1000.00")
    await _recompute(db, tax_return)
    await db.refresh(tax_return)
    [schedule_1] = await tax_return_repo.get_form_instances(db, tax_return.id, "schedule_1")
    line_5 = next(f for f in schedule_1.fields if f.field_id == "line_5")
    line_5.value_numeric, line_5.is_overridden = Decimal("800.00"), True
    await db.commit()
    await db.refresh(tax_return)

    lines = await _recompute(db, tax_return)

    assert lines["schedule_1"]["line_10"] == Decimal("800.00")
    assert lines["1040"]["line_8"] == Decimal("800.00")
