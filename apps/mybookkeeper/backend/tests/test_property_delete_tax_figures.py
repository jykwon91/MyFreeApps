"""A property on a tax form can't be deleted, even with no transactions: its figures would go with it."""
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from datetime import date
from decimal import Decimal
from unittest.mock import patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrgRole
from app.models.properties.property import Property, PropertyType
from app.models.properties.property_classification import PropertyClassification
from app.models.tax.tax_form_field import TaxFormField
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.tax.tax_return import TaxReturn
from app.models.user.user import User
from app.services.properties import property_service
from app.services.properties.property_has_tax_records_error import PropertyHasTaxRecordsError


@pytest.fixture(autouse=True)
def _service_uses_the_test_session(db: AsyncSession) -> Iterator[None]:
    @asynccontextmanager
    async def _unit_of_work() -> AsyncIterator[AsyncSession]:
        yield db
        await db.commit()

    with patch.object(property_service, "unit_of_work", _unit_of_work):
        yield


def _ctx(org: Organization, user: User) -> RequestContext:
    return RequestContext(organization_id=org.id, user_id=user.id, org_role=OrgRole.OWNER)


async def _house(db: AsyncSession, org: Organization, user: User, **values: object) -> Property:
    fields: dict[str, object] = dict(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, name="Elm House",
        classification=PropertyClassification.INVESTMENT, type=PropertyType.LONG_TERM,
    )
    fields.update(values)
    house = Property(**fields)
    db.add(house)
    await db.commit()
    return house


async def _depreciable_house(db: AsyncSession, org: Organization, user: User, **values: object) -> Property:
    inputs: dict[str, object] = {"purchase_price": Decimal("300000"), "date_placed_in_service": date(2020, 1, 1)}
    return await _house(db, org, user, **{**inputs, **values})


async def _return(db: AsyncSession, org: Organization, year: int = 2025, status: str = "draft") -> TaxReturn:
    tax_return = TaxReturn(id=uuid.uuid4(), organization_id=org.id, tax_year=year, status=status)
    db.add(tax_return)
    await db.commit()
    return tax_return


async def _saved_figure(
    db: AsyncSession, tax_return: TaxReturn, house: Property, amount: Decimal,
    form_name: str = "form_4562", source_type: str = "computed", overridden: bool = False,
) -> None:
    instance = TaxFormInstance(
        id=uuid.uuid4(), tax_return_id=tax_return.id, form_name=form_name, source_type=source_type,
        property_id=house.id,
    )
    instance.fields = [
        TaxFormField(field_id="amount", field_label="Amount", value_numeric=amount, is_overridden=overridden),
    ]
    db.add(instance)
    await db.commit()


async def _refused(org: Organization, user: User, house: Property) -> PropertyHasTaxRecordsError:
    with pytest.raises(PropertyHasTaxRecordsError) as refused:
        await property_service.delete_property(_ctx(org, user), house.id)
    assert refused.value.transaction_count == 0
    return refused.value


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("form_name", "source_type", "status"),
    [("form_4562", "computed", "draft"), ("1098", "extracted", "draft"), ("schedule_e", "computed", "filed")],
)
async def test_a_saved_figure_keeps_the_property(
    db: AsyncSession, test_user: User, test_org: Organization,
    form_name: str, source_type: str, status: str,
) -> None:
    house = await _house(db, test_org, test_user)
    await _saved_figure(
        db, await _return(db, test_org, status=status), house, Decimal("10909.09"), form_name, source_type,
    )

    await _refused(test_org, test_user, house)


@pytest.mark.asyncio
async def test_depreciation_an_unfiled_return_hasnt_computed_yet_keeps_the_property(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = await _depreciable_house(db, test_org, test_user, is_active=False)
    await _return(db, test_org)

    await _refused(test_org, test_user, house)


@pytest.mark.asyncio
async def test_a_form_of_zeroes_doesnt_keep_the_property(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = await _house(db, test_org, test_user)
    await _saved_figure(db, await _return(db, test_org), house, Decimal("0"))

    assert await property_service.delete_property(_ctx(test_org, test_user), house.id) is True


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("year", "status", "values"),
    [
        (2025, "filed", {}),  # a filed return is never recomputed
        (2020, "draft", {"date_placed_in_service": date(2021, 1, 1)}),  # before it was placed in service
        (2025, "draft", {"land_value": Decimal("300000")}),  # all land
        (2025, "draft", {"classification": PropertyClassification.SECOND_HOME, "type": None}),
    ],
)
async def test_a_rental_that_puts_nothing_on_a_return_is_deleted(
    db: AsyncSession, test_user: User, test_org: Organization,
    year: int, status: str, values: dict[str, object],
) -> None:
    house = await _depreciable_house(db, test_org, test_user, **values)
    await _return(db, test_org, year, status)

    assert await property_service.delete_property(_ctx(test_org, test_user), house.id) is True


@pytest.mark.asyncio
async def test_a_depreciable_rental_with_no_tax_return_is_deleted(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = await _depreciable_house(db, test_org, test_user)

    assert await property_service.delete_property(_ctx(test_org, test_user), house.id) is True


@pytest.mark.asyncio
async def test_another_propertys_figures_dont_keep_the_property(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = await _house(db, test_org, test_user)
    on_the_return = await _depreciable_house(db, test_org, test_user, name="Oak House")
    await _saved_figure(db, await _return(db, test_org), on_the_return, Decimal("10909.09"))

    assert await property_service.delete_property(_ctx(test_org, test_user), house.id) is True
    await _refused(test_org, test_user, on_the_return)


@pytest.mark.asyncio
async def test_another_organizations_return_doesnt_keep_the_property(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = await _depreciable_house(db, test_org, test_user)
    other = Organization(id=uuid.uuid4(), name="Other", created_by=test_user.id)
    db.add(other)
    await db.commit()
    await _saved_figure(db, await _return(db, other), house, Decimal("500"))

    assert await property_service.delete_property(_ctx(test_org, test_user), house.id) is True


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("form_name", "source_type", "status", "overridden", "clears"),
    [
        ("schedule_e", "computed", "draft", False, True),
        ("form_4562", "computed", "ready", False, True),
        ("schedule_e", "computed", "filed", False, False),  # a filed return stays as filed
        ("schedule_e", "computed", "draft", True, False),
        ("1098", "extracted", "draft", False, False),
        ("schedule_e", "manual", "draft", False, False),
    ],
)
async def test_says_whether_a_recompute_would_clear_the_figures(
    db: AsyncSession, test_user: User, test_org: Organization,
    form_name: str, source_type: str, status: str, overridden: bool, clears: bool,
) -> None:
    house = await _house(db, test_org, test_user)
    await _saved_figure(
        db, await _return(db, test_org, status=status), house, Decimal("500"), form_name, source_type, overridden,
    )

    assert (await _refused(test_org, test_user, house)).recompute_clears is clears


@pytest.mark.asyncio
async def test_depreciation_still_due_isnt_cleared_by_a_recompute(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = await _depreciable_house(db, test_org, test_user)
    await _saved_figure(db, await _return(db, test_org), house, Decimal("500"))

    assert (await _refused(test_org, test_user, house)).recompute_clears is False
