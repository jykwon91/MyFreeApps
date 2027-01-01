import uuid
from datetime import date
from decimal import Decimal
from collections.abc import Sequence

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.properties.property import Property, PropertyType
from app.models.properties.property_classification import PropertyClassification


async def list_by_org(db: AsyncSession, organization_id: uuid.UUID) -> Sequence[Property]:
    result = await db.execute(
        select(Property)
        .options(selectinload(Property.activity_periods))
        .where(Property.organization_id == organization_id)
    )
    return result.scalars().all()


async def get_by_id(
    db: AsyncSession, property_id: uuid.UUID, organization_id: uuid.UUID
) -> Property | None:
    result = await db.execute(
        select(Property)
        .options(selectinload(Property.activity_periods))
        .where(
            Property.id == property_id,
            Property.organization_id == organization_id,
        )
    )
    return result.scalar_one_or_none()


async def lock_for_delete(
    db: AsyncSession, property_id: uuid.UUID, organization_id: uuid.UUID
) -> Property | None:
    """The property, row-locked ``FOR UPDATE`` until commit.

    Filing a transaction or a split share under a property takes a key-share
    lock on its row (the foreign key), so while this is held no new one can
    appear, and one already being written is waited for.
    """
    result = await db.execute(
        select(Property)
        .where(
            Property.id == property_id,
            Property.organization_id == organization_id,
        )
        .with_for_update()
    )
    return result.scalar_one_or_none()


async def get_by_name(
    db: AsyncSession, organization_id: uuid.UUID, name: str
) -> Property | None:
    result = await db.execute(
        select(Property).where(
            Property.organization_id == organization_id,
            func.lower(Property.name) == name.lower(),
        )
    )
    return result.scalar_one_or_none()


async def create(db: AsyncSession, prop: Property) -> Property:
    db.add(prop)
    await db.flush()
    return prop


async def create_property(
    db: AsyncSession,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    name: str,
    address: str,
    classification: PropertyClassification = PropertyClassification.UNCLASSIFIED,
    type: PropertyType | None = None,
    purchase_price: Decimal | None = None,
) -> Property:
    prop = Property(
        organization_id=organization_id,
        user_id=user_id,
        name=name,
        address=address,
        classification=classification,
        type=type,
        purchase_price=purchase_price,
    )
    db.add(prop)
    await db.flush()
    return prop


async def delete(db: AsyncSession, prop: Property) -> None:
    await db.delete(prop)


async def get_name_map(
    db: AsyncSession, organization_id: uuid.UUID
) -> dict[uuid.UUID, str]:
    result = await db.execute(
        select(Property.id, Property.name).where(
            Property.organization_id == organization_id,
        )
    )
    return {row.id: row.name for row in result.all()}


async def get_labels_by_ids(
    db: AsyncSession, organization_id: uuid.UUID, property_ids: list[uuid.UUID],
) -> dict[uuid.UUID, str]:
    """Return {property_id: address_or_name} for the org's properties among ``property_ids``."""
    if not property_ids:
        return {}
    result = await db.execute(
        select(Property.id, Property.name, Property.address).where(
            Property.organization_id == organization_id,
            Property.id.in_(property_ids),
        )
    )
    return {
        prop.id: (prop.address or prop.name)
        for prop in result.all()
    }


async def get_classifications_by_ids(
    db: AsyncSession, organization_id: uuid.UUID, property_ids: list[uuid.UUID],
) -> dict[uuid.UUID, str]:
    """Return {property_id: classification_name} for the org's properties among ``property_ids``."""
    if not property_ids:
        return {}
    result = await db.execute(
        select(Property.id, Property.classification).where(
            Property.organization_id == organization_id,
            Property.id.in_(property_ids),
        )
    )
    return {
        row.id: row.classification.name if row.classification else "UNCLASSIFIED"
        for row in result.all()
    }


async def list_depreciable(
    db: AsyncSession, organization_id: uuid.UUID,
) -> list[Property]:
    """Return rental (investment) properties with a purchase price and a date_placed_in_service set.

    A primary residence or second home isn't depreciated, and an unclassified one isn't
    on Schedule E, so neither gets a Form 4562. A deactivated rental still does:
    deactivating must not take anything off a tax form.
    """
    result = await db.execute(
        select(Property).where(
            Property.organization_id == organization_id,
            Property.classification == PropertyClassification.INVESTMENT,
            Property.purchase_price.isnot(None),
            Property.date_placed_in_service.isnot(None),
        )
    )
    return list(result.scalars().all())


async def list_with_purchase_price(
    db: AsyncSession, organization_id: uuid.UUID,
) -> list[Property]:
    """Return properties, active or not, that have a purchase price set."""
    result = await db.execute(
        select(Property).where(
            Property.organization_id == organization_id,
            Property.purchase_price.isnot(None),
        )
    )
    return list(result.scalars().all())


async def list_active(
    db: AsyncSession, organization_id: uuid.UUID,
) -> list[Property]:
    """Return all active properties for an organization."""
    result = await db.execute(
        select(Property).where(
            Property.organization_id == organization_id,
            Property.is_active.is_(True),
        )
    )
    return list(result.scalars().all())


async def set_estimated_value(
    db: AsyncSession, prop: Property, *, value_cents: int | None, as_of: date | None,
) -> Property:
    prop.estimated_value_cents = value_cents
    prop.estimated_value_as_of = as_of
    await db.flush()
    return prop
