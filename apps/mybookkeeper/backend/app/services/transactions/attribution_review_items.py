"""Review-queue rows as API items, with the house choices a conflict needs."""
import uuid
from collections.abc import Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.transactions.rent_attribution_review_queue import (
    RentAttributionReviewQueue,
)
from app.repositories.leases import signed_lease_repo
from app.repositories.properties import property_repo
from app.schemas.transactions.attribution import (
    AttributionPropertySummary,
    AttributionReviewItemRead,
)
from app.services.leases.listing_resolution import (
    applicant_leases,
    houses_holding_date,
    lease_house_ids,
)
from app.services.transactions.placement_precedence import is_placed
from app.services.transactions.tenancy_window import lapsed_end_on

TenantLeases = tuple[list[SignedLease], dict[uuid.UUID, uuid.UUID | None]]
"""A tenant's leases and the house each one is at, loaded once per tenant."""


async def _leases_of(
    db: AsyncSession, applicant: Applicant, organization_id: uuid.UUID, tenant_leases: dict[uuid.UUID, TenantLeases],
) -> TenantLeases:
    if applicant.id not in tenant_leases:
        leases = await applicant_leases(db, applicant, organization_id)
        tenant_leases[applicant.id] = (leases, await lease_house_ids(db, leases, organization_id))
    return tenant_leases[applicant.id]


async def _house_choices(
    db: AsyncSession,
    row: RentAttributionReviewQueue,
    organization_id: uuid.UUID,
    tenant_leases: dict[uuid.UUID, TenantLeases],
    house_names: dict[uuid.UUID, str],
) -> list[AttributionPropertySummary]:
    """The houses a tenant's leases hold the payment's date at, when there are two or more.

    None for a payment already placed (under a house or split): the host has chosen.
    """
    applicant, txn = row.proposed_applicant, row.transaction
    if applicant is None or txn is None or is_placed(txn):
        return []
    leases, house_of = await _leases_of(db, applicant, organization_id, tenant_leases)
    house_ids = await houses_holding_date(
        db, applicant, organization_id, txn.transaction_date, leases=leases, house_of=house_of,
    )
    if len(house_ids) < 2:
        return []
    return sorted(
        (AttributionPropertySummary(id=house_id, name=house_names[house_id]) for house_id in house_ids if house_id in house_names),
        key=lambda house: (house.name, str(house.id)),
    )


async def to_review_items(
    db: AsyncSession, rows: Sequence[RentAttributionReviewQueue], organization_id: uuid.UUID,
) -> list[AttributionReviewItemRead]:
    """One query for the house names and one per tenant for leases (and one per listing-linked lease), however many rows queue."""
    house_names = await property_repo.get_name_map(db, organization_id)
    tenant_leases: dict[uuid.UUID, TenantLeases] = {}
    all_leases: dict[uuid.UUID, list[SignedLease]] = {}
    items = []
    for row in rows:
        item = AttributionReviewItemRead.model_validate(row)
        item.house_choices = await _house_choices(db, row, organization_id, tenant_leases, house_names)
        if row.proposed_applicant is not None and row.transaction is not None:
            # The queueing decision read every live lease of the tenant (``Applicant.signed_leases``), so the reason does too.
            if row.proposed_applicant.id not in all_leases:
                all_leases[row.proposed_applicant.id] = await signed_lease_repo.list_live_for_applicant(
                    db, organization_id=organization_id, applicant_id=row.proposed_applicant.id,
                )
            item.lapsed_tenancy_ended_on = lapsed_end_on(
                row.proposed_applicant, row.transaction.transaction_date, all_leases[row.proposed_applicant.id],
            )
        items.append(item)
    return items
