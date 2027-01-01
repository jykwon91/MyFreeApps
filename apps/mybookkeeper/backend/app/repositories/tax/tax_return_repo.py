import uuid
from collections.abc import Iterable, Sequence
from decimal import Decimal

from platform_shared.repositories.audited_writes import delete_rows, update_rows
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.tax_return_enums import TAX_RETURN_STATUS_FILED
from app.core.tax_total_inputs import tax_total_inputs
from app.models.tax.tax_form_field import TaxFormField
from app.models.tax.tax_form_field_source import TaxFormFieldSource
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.tax.tax_return import TaxReturn
from app.models.transactions.transaction import Transaction


async def get_or_create_for_year(
    db: AsyncSession,
    organization_id: uuid.UUID,
    tax_year: int,
) -> TaxReturn:
    result = await db.execute(
        select(TaxReturn).where(
            TaxReturn.organization_id == organization_id,
            TaxReturn.tax_year == tax_year,
        )
    )
    existing = result.scalar_one_or_none()
    if existing:
        return existing

    tax_return = TaxReturn(
        organization_id=organization_id,
        tax_year=tax_year,
    )
    db.add(tax_return)
    await db.flush()
    return tax_return


async def list_by_org(
    db: AsyncSession, organization_id: uuid.UUID
) -> Sequence[TaxReturn]:
    result = await db.execute(
        select(TaxReturn)
        .where(TaxReturn.organization_id == organization_id)
        .order_by(TaxReturn.tax_year.desc())
    )
    return result.scalars().all()


async def get_by_id(
    db: AsyncSession, tax_return_id: uuid.UUID, organization_id: uuid.UUID
) -> TaxReturn | None:
    result = await db.execute(
        select(TaxReturn).where(
            TaxReturn.id == tax_return_id,
            TaxReturn.organization_id == organization_id,
        )
    )
    return result.scalar_one_or_none()


async def update(db: AsyncSession, tax_return: TaxReturn) -> TaxReturn:
    await db.flush()
    return tax_return


async def delete(db: AsyncSession, tax_return: TaxReturn) -> None:
    await db.delete(tax_return)


async def set_needs_recompute(
    db: AsyncSession, tax_return: TaxReturn, value: bool = True
) -> None:
    tax_return.needs_recompute = value
    await db.flush()


async def flag_unfiled_for_recompute(
    db: AsyncSession, organization_id: uuid.UUID,
) -> None:
    await update_rows(
        db,
        TaxReturn,
        TaxReturn.organization_id == organization_id,
        TaxReturn.status != TAX_RETURN_STATUS_FILED,
        TaxReturn.needs_recompute.is_(False),
        values={"needs_recompute": True},
    )


async def flag_unfiled_where_counted(
    db: AsyncSession, transactions: Iterable[Transaction],
) -> None:
    """Flag the unfiled returns of every organization with a row among these that counts towards a total.

    Call it on the rows as they stand when they count: after a create or an approve, before a delete.
    """
    for organization_id in {t.organization_id for t in transactions if tax_total_inputs(t) is not None}:
        await flag_unfiled_for_recompute(db, organization_id)


async def flag_unfiled_if_totals_moved(
    db: AsyncSession, transaction: Transaction, old_tax_inputs: tuple[object, ...] | None,
) -> None:
    """Flag the organization's unfiled returns when an edit changed what the row adds to their totals.

    ``old_tax_inputs`` is ``tax_total_inputs(transaction)`` taken before the edit.
    """
    if tax_total_inputs(transaction) != old_tax_inputs:
        await flag_unfiled_for_recompute(db, transaction.organization_id)


async def create_return(
    db: AsyncSession,
    *,
    organization_id: uuid.UUID,
    tax_year: int,
    filing_status: str = "single",
    jurisdiction: str = "federal",
) -> TaxReturn:
    tax_return = TaxReturn(
        organization_id=organization_id,
        tax_year=tax_year,
        filing_status=filing_status,
        jurisdiction=jurisdiction,
    )
    db.add(tax_return)
    await db.flush()
    return tax_return


async def get_by_id_with_forms(
    db: AsyncSession, return_id: uuid.UUID, organization_id: uuid.UUID
) -> TaxReturn | None:
    result = await db.execute(
        select(TaxReturn)
        .where(
            TaxReturn.id == return_id,
            TaxReturn.organization_id == organization_id,
        )
        .options(selectinload(TaxReturn.form_instances))
    )
    return result.scalar_one_or_none()


async def get_by_org_year(
    db: AsyncSession,
    organization_id: uuid.UUID,
    tax_year: int,
    jurisdiction: str = "federal",
) -> TaxReturn | None:
    result = await db.execute(
        select(TaxReturn).where(
            TaxReturn.organization_id == organization_id,
            TaxReturn.tax_year == tax_year,
            TaxReturn.jurisdiction == jurisdiction,
        )
    )
    return result.scalar_one_or_none()


async def list_for_org(
    db: AsyncSession, organization_id: uuid.UUID
) -> Sequence[TaxReturn]:
    result = await db.execute(
        select(TaxReturn)
        .where(TaxReturn.organization_id == organization_id)
        .order_by(TaxReturn.tax_year.desc())
    )
    return result.scalars().all()


async def get_form_instances(
    db: AsyncSession, tax_return_id: uuid.UUID, form_name: str
) -> Sequence[TaxFormInstance]:
    result = await db.execute(
        select(TaxFormInstance)
        .where(
            TaxFormInstance.tax_return_id == tax_return_id,
            TaxFormInstance.form_name == form_name,
        )
        .options(
            selectinload(TaxFormInstance.fields).selectinload(TaxFormField.sources),
        )
    )
    return result.scalars().all()


async def get_all_form_instances(
    db: AsyncSession, tax_return_id: uuid.UUID
) -> Sequence[TaxFormInstance]:
    result = await db.execute(
        select(TaxFormInstance)
        .where(TaxFormInstance.tax_return_id == tax_return_id)
        .options(
            selectinload(TaxFormInstance.fields).selectinload(TaxFormField.sources),
        )
    )
    return result.scalars().all()


async def clear_computed_forms_without_property(
    db: AsyncSession, tax_return_id: uuid.UUID, form_name: str, *, keep_label: str | None = None,
) -> None:
    """Delete what was worked out on this kind's computed forms whose property was deleted.

    A form someone entered values on stays, with only those values.
    ``keep_label`` names a form that never had a property, the total across properties.
    """
    without_property = (
        TaxFormInstance.tax_return_id == tax_return_id,
        TaxFormInstance.form_name == form_name,
        TaxFormInstance.source_type == "computed",
        TaxFormInstance.property_id.is_(None),
        or_(TaxFormInstance.instance_label.is_(None), TaxFormInstance.instance_label != (keep_label or "")),
    )
    await delete_rows(
        db, TaxFormInstance, *without_property, ~TaxFormInstance.fields.any(TaxFormField.is_overridden),
    )
    await delete_rows(
        db,
        TaxFormField,
        TaxFormField.form_instance_id.in_(select(TaxFormInstance.id).where(*without_property)),
        ~TaxFormField.is_overridden,
    )


async def upsert_form_instance(
    db: AsyncSession,
    tax_return_id: uuid.UUID,
    form_name: str,
    source_type: str,
    *,
    property_id: uuid.UUID | None = None,
    activity_id: uuid.UUID | None = None,
    instance_label: str | None = None,
    match_label: bool = False,
) -> TaxFormInstance:
    """The return's form of this kind for this activity if one is given, else for this property (or none).

    ``match_label`` also requires the label, for a form that shares having no
    property with those of deleted properties.
    """
    stmt = select(TaxFormInstance).where(
        TaxFormInstance.tax_return_id == tax_return_id,
        TaxFormInstance.form_name == form_name,
        TaxFormInstance.source_type == source_type,
    )
    if activity_id is not None:
        stmt = stmt.where(TaxFormInstance.activity_id == activity_id)
    elif property_id is not None:
        stmt = stmt.where(TaxFormInstance.property_id == property_id)
    else:
        stmt = stmt.where(TaxFormInstance.property_id.is_(None))
    if match_label:
        stmt = stmt.where(TaxFormInstance.instance_label == instance_label)

    result = await db.execute(stmt)
    instance = result.scalar_one_or_none()

    if instance:
        if instance_label is not None:
            instance.instance_label = instance_label
        return instance

    instance = TaxFormInstance(
        tax_return_id=tax_return_id,
        form_name=form_name,
        source_type=source_type,
        property_id=property_id,
        activity_id=activity_id,
        instance_label=instance_label,
    )
    db.add(instance)
    await db.flush()
    return instance


async def upsert_field(
    db: AsyncSession,
    form_instance_id: uuid.UUID,
    field_id: str,
    field_label: str,
    *,
    value_numeric: Decimal | None = None,
    value_text: str | None = None,
    value_boolean: bool | None = None,
    is_calculated: bool = False,
) -> TaxFormField:
    result = await db.execute(
        select(TaxFormField).where(
            TaxFormField.form_instance_id == form_instance_id,
            TaxFormField.field_id == field_id,
        )
    )
    field = result.scalar_one_or_none()

    if field:
        if not field.is_overridden:
            field.value_numeric = value_numeric
            field.value_text = value_text
            field.value_boolean = value_boolean
            field.is_calculated = is_calculated
        return field

    field = TaxFormField(
        form_instance_id=form_instance_id,
        field_id=field_id,
        field_label=field_label,
        value_numeric=value_numeric,
        value_text=value_text,
        value_boolean=value_boolean,
        is_calculated=is_calculated,
    )
    db.add(field)
    await db.flush()
    return field


async def replace_field_sources(
    db: AsyncSession,
    field_id: uuid.UUID,
    sources: list[TaxFormFieldSource],
) -> None:
    result = await db.execute(
        select(TaxFormFieldSource).where(TaxFormFieldSource.field_id == field_id)
    )
    for existing in result.scalars().all():
        await db.delete(existing)
    await db.flush()
    for source in sources:
        db.add(source)
    await db.flush()


async def get_field_by_id(
    db: AsyncSession, field_id: uuid.UUID
) -> TaxFormField | None:
    result = await db.execute(
        select(TaxFormField).where(TaxFormField.id == field_id)
    )
    return result.scalar_one_or_none()


async def get_field_by_id_with_instance(
    db: AsyncSession, field_id: uuid.UUID
) -> TaxFormField | None:
    result = await db.execute(
        select(TaxFormField)
        .where(TaxFormField.id == field_id)
        .options(selectinload(TaxFormField.form_instance))
    )
    return result.scalar_one_or_none()


async def get_w2_instances_with_fields(
    db: AsyncSession,
    organization_id: uuid.UUID,
    year: int,
) -> Sequence[TaxFormInstance]:
    """Return all W-2 TaxFormInstances for the given org/year, with fields eagerly loaded."""
    return_result = await db.execute(
        select(TaxReturn.id)
        .where(TaxReturn.organization_id == organization_id, TaxReturn.tax_year == year)
    )
    return_ids = [row[0] for row in return_result.all()]
    if not return_ids:
        return []

    result = await db.execute(
        select(TaxFormInstance)
        .where(
            TaxFormInstance.tax_return_id.in_(return_ids),
            TaxFormInstance.form_name == "w2",
        )
        .options(selectinload(TaxFormInstance.fields))
    )
    return result.scalars().all()
