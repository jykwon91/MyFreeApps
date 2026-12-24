"""Review-queue rows as API items, with the house choices a conflict needs."""
import uuid
from collections.abc import Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.repositories.properties import property_repo
from app.schemas.transactions.attribution import (
    AttributionPropertySummary,
    AttributionReviewItemRead,
)
from app.services.leases.listing_resolution import houses_holding_date


async def _house_choices(
    db: AsyncSession, row: RentAttributionReviewQueue, organization_id: uuid.UUID,
) -> list[AttributionPropertySummary]:
    """The houses a tenant's leases hold the payment's date at, when there are two or more."""
    applicant, txn = row.proposed_applicant, row.transaction
    if applicant is None or txn is None or txn.property_id is not None:
        return []
    house_ids = await houses_holding_date(db, applicant, organization_id, txn.transaction_date)
    if len(house_ids) < 2:
        return []
    houses = [await property_repo.get_by_id(db, house_id, organization_id=organization_id) for house_id in house_ids]
    return sorted(
        (AttributionPropertySummary(id=house.id, name=house.name) for house in houses if house is not None),
        key=lambda house: (house.name, str(house.id)),
    )


async def to_review_items(
    db: AsyncSession, rows: Sequence[RentAttributionReviewQueue], organization_id: uuid.UUID,
) -> list[AttributionReviewItemRead]:
    items = []
    for row in rows:
        item = AttributionReviewItemRead.model_validate(row)
        item.house_choices = await _house_choices(db, row, organization_id)
        items.append(item)
    return items
