"""A tax return still recomputes after one of its rentals is deleted, on the real database.

Deleting a property keeps the return's forms for it but empties their property
(``ON DELETE SET NULL``), which SQLite's tests don't do. Skipped without
``MBK_TEST_POSTGRES_URL`` (an asyncpg URL of a database at alembic head).
"""
import uuid
from collections.abc import AsyncIterator
from datetime import date
from decimal import Decimal

import pytest
import pytest_asyncio
from sqlalchemy import delete

from app.core.context import RequestContext
from app.models.organization.organization_member import OrgRole
from app.models.properties.property import Property, PropertyType
from app.models.properties.property_classification import PropertyClassification
from app.models.tax.tax_return import TaxReturn
from app.models.transactions.transaction import Transaction
from app.repositories import property_repo, tax_return_repo
from app.services.properties import property_service
from app.services.tax import tax_recompute_service
from tests.transaction_postgres_support import (
    POSTGRES_URL,
    Workspace,
    a_transaction,
    open_workspace,
    requires_postgres,
)

pytestmark = [requires_postgres, pytest.mark.asyncio]

_KEPT_RENT = Decimal("12000.00")
_DELETED_RENT = Decimal("9000.00")


@pytest_asyncio.fixture()
async def workspace(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        for module in ("app.services.tax.tax_recompute_service", "app.services.tax.tax_validation",
                       "app.services.properties.property_service"):
            monkeypatch.setattr(f"{module}.unit_of_work", ws.sessions.begin)
        yield ws


async def _seed(ws: Workspace) -> uuid.UUID:
    return_id = uuid.uuid4()
    async with ws.sessions.begin() as db:
        for house_id, rent in ((ws.old_house, _DELETED_RENT), (ws.new_house, _KEPT_RENT)):
            house = await db.get_one(Property, house_id)
            house.classification = PropertyClassification.INVESTMENT
            house.type = PropertyType.LONG_TERM
            house.purchase_price = Decimal("275000.00")
            house.land_value = Decimal("0.00")
            house.date_placed_in_service = date(2020, 1, 1)
            income = a_transaction(
                ws, property_id=house_id, amount=rent, transaction_type="income", category="rental_revenue",
            )
            income.schedule_e_line = "line_3_rents_received"
            income.tax_relevant = True
            db.add(income)
        db.add(TaxReturn(id=return_id, organization_id=ws.org_id, tax_year=2026, filing_status="single"))
    return return_id


async def _delete(ws: Workspace, house_id: uuid.UUID) -> None:
    """Only the row goes, so its rent is left with no property."""
    async with ws.sessions.begin() as db:
        await property_repo.delete(db, await db.get_one(Property, house_id))


async def test_deleting_a_rental_marks_unfiled_returns_for_recompute(workspace: Workspace) -> None:
    return_id = await _seed(workspace)
    await tax_recompute_service.recompute(workspace.org_id, return_id)
    async with workspace.sessions.begin() as db:
        await db.execute(delete(Transaction).where(Transaction.property_id == workspace.old_house))
        assert not (await db.get_one(TaxReturn, return_id)).needs_recompute
    ctx = RequestContext(
        organization_id=workspace.org_id, user_id=workspace.user_id, org_role=OrgRole.OWNER,
    )

    assert await property_service.delete_property(ctx, workspace.old_house)

    async with workspace.sessions() as db:
        assert (await db.get_one(TaxReturn, return_id)).needs_recompute


async def _computed(ws: Workspace, return_id: uuid.UUID, form: str) -> dict[str | None, dict[str, Decimal | None]]:
    async with ws.sessions() as db:
        return {
            instance.instance_label: {f.field_id: f.value_numeric for f in instance.fields}
            for instance in await tax_return_repo.get_form_instances(db, return_id, form)
        }


async def test_recompute_drops_a_deleted_rentals_forms_and_keeps_the_others(workspace: Workspace) -> None:
    return_id = await _seed(workspace)
    await tax_recompute_service.recompute(workspace.org_id, return_id)
    assert len(await _computed(workspace, return_id, "schedule_e")) == 3

    await _delete(workspace, workspace.old_house)

    for _ in range(2):
        await tax_recompute_service.recompute(workspace.org_id, return_id)
    forms = await _computed(workspace, return_id, "schedule_e")
    assert sorted(label or "" for label in forms) == ["102 Example", "Total (all properties)"]
    assert forms["Total (all properties)"]["line_26"] == _KEPT_RENT - Decimal("10000.00")
    assert list(await _computed(workspace, return_id, "form_4562")) == ["102 Example"]


async def test_the_total_is_cleared_once_the_only_rental_is_deleted(workspace: Workspace) -> None:
    return_id = await _seed(workspace)
    await tax_recompute_service.recompute(workspace.org_id, return_id)
    for house in (workspace.old_house, workspace.new_house):
        await _delete(workspace, house)

    await tax_recompute_service.recompute(workspace.org_id, return_id)

    forms = await _computed(workspace, return_id, "schedule_e")
    assert forms == {"Total (all properties)": {"line_26": Decimal("0.00")}}


async def _enter_by_hand(ws: Workspace, return_id: uuid.UUID, form: str, field_id: str, amount: Decimal) -> None:
    async with ws.sessions.begin() as db:
        [field] = [
            f for instance in await tax_return_repo.get_form_instances(db, return_id, form)
            if instance.property_id == ws.old_house
            for f in instance.fields if f.field_id == field_id
        ]
        field.value_numeric = amount
        field.is_overridden = True


async def test_what_a_person_entered_on_a_deleted_rentals_forms_stays(workspace: Workspace) -> None:
    """It stays out of the total, like the rest of the deleted rental."""
    return_id = await _seed(workspace)
    await tax_recompute_service.recompute(workspace.org_id, return_id)
    labels = set(await _computed(workspace, return_id, "form_4562"))
    await _enter_by_hand(workspace, return_id, "schedule_e", "line_3", Decimal("8500.00"))
    await _enter_by_hand(workspace, return_id, "form_4562", "depreciation_amount", Decimal("7000.00"))
    await _delete(workspace, workspace.old_house)

    for _ in range(2):
        await tax_recompute_service.recompute(workspace.org_id, return_id)

    [deleted] = labels - {"102 Example"}
    schedule_e = await _computed(workspace, return_id, "schedule_e")
    assert schedule_e[deleted] == {"line_3": Decimal("8500.00")}
    assert schedule_e["Total (all properties)"] == {"line_26": _KEPT_RENT - Decimal("10000.00")}
    assert (await _computed(workspace, return_id, "form_4562"))[deleted] == {"depreciation_amount": Decimal("7000.00")}
