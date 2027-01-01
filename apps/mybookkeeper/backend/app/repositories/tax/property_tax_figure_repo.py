"""What a property puts on the organization's tax returns."""
import uuid

from sqlalchemy import exists, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql import ColumnElement

from app.core.tax_return_enums import TAX_RETURN_STATUS_FILED
from app.models.tax.tax_form_field import TaxFormField
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.tax.tax_return import TaxReturn

# The computed forms of a property that a recompute rewrites.
_RECOMPUTED_FORMS = ("form_4562", "schedule_e")


def _saved_figures(organization_id: uuid.UUID, property_id: uuid.UUID) -> tuple[ColumnElement[bool], ...]:
    return (
        TaxFormField.form_instance_id == TaxFormInstance.id,
        TaxFormInstance.tax_return_id == TaxReturn.id,
        TaxReturn.organization_id == organization_id,
        TaxFormInstance.property_id == property_id,
        TaxFormField.value_numeric != 0,
    )


async def has_saved_figures(
    db: AsyncSession, organization_id: uuid.UUID, property_id: uuid.UUID,
) -> bool:
    """Whether a saved form of the property, on any return, holds an amount other than zero."""
    result = await db.execute(select(exists().where(*_saved_figures(organization_id, property_id))))
    return result.scalar_one()


async def has_figures_a_recompute_keeps(
    db: AsyncSession, organization_id: uuid.UUID, property_id: uuid.UUID,
) -> bool:
    """Whether any of those amounts is on a filed return, was entered by hand or read from a document."""
    result = await db.execute(select(exists().where(
        *_saved_figures(organization_id, property_id),
        or_(
            TaxReturn.status == TAX_RETURN_STATUS_FILED,
            TaxFormInstance.source_type != "computed",
            TaxFormInstance.form_name.notin_(_RECOMPUTED_FORMS),
            TaxFormField.is_overridden,
        ),
    )))
    return result.scalar_one()


async def list_unfiled_tax_years(db: AsyncSession, organization_id: uuid.UUID) -> list[int]:
    result = await db.execute(
        select(TaxReturn.tax_year).where(
            TaxReturn.organization_id == organization_id,
            TaxReturn.status != TAX_RETURN_STATUS_FILED,
        )
    )
    return list(result.scalars().all())
