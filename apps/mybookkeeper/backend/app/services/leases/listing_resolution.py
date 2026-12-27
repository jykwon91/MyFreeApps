"""Resolve the listing and the house (property) a tenant occupies.

A tenant's lease is the hinge between a person and a property: rent
attribution stamps ``transaction.property_id`` through it, and a rent receipt
prints the property address from it.

The lease records its house in ``property_id``. Older leases may lack it, and
a lease's ``listing_id`` is optional on both creation paths, so the walk falls
back to the lease's listing and then to the listing the applicant's
originating inquiry came in through.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections.abc import Mapping, Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.lease_enums import LEASE_EXECUTED_STATUSES
from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.listings.listing import Listing
from app.repositories.inquiries import inquiry_repo
from app.repositories.listings import listing_repo
from app.repositories.leases import signed_lease_repo
from app.services.leases.lease_selection import lease_covers, lease_term_holds, leases_for_date


async def _lease_property_id(
    db: AsyncSession, lease: SignedLease, organization_id: uuid.UUID,
) -> uuid.UUID | None:
    """The house a lease records, else its listing's house."""
    if lease.property_id:
        return lease.property_id
    if not lease.listing_id:
        return None
    listing = await listing_repo.get_by_id(
        db, lease.listing_id, organization_id, include_deleted=True,
    )
    return listing.property_id if listing is not None else None


async def applicant_leases(
    db: AsyncSession, applicant: Applicant, organization_id: uuid.UUID,
) -> list[SignedLease]:
    return await signed_lease_repo.list_for_applicant(
        db,
        user_id=applicant.user_id,
        organization_id=organization_id,
        applicant_id=applicant.id,
    )


async def resolve_property_id_for_applicant(
    db: AsyncSession,
    applicant: Applicant,
    organization_id: uuid.UUID,
    on: _dt.date,
) -> uuid.UUID | None:
    """Return the house this applicant rented on ``on``, or ``None``.

    A tenant who moved between houses has one lease per house, so the lease
    that covers ``on`` decides (``lease_selection.leases_for_date``): term
    first, then term plus grace, else the nearest lease that started before
    the date, else the earliest lease. A lease that names no house defers to
    the next best one. Last, the property of the listing their inquiry came
    in through.
    """
    for lease in leases_for_date(await applicant_leases(db, applicant, organization_id), on):
        property_id = await _lease_property_id(db, lease, organization_id)
        if property_id:
            return property_id

    listing = await resolve_inquiry_listing(
        db, applicant=applicant, organization_id=organization_id,
    )
    return listing.property_id if listing is not None else None


async def leases_at_house(
    db: AsyncSession,
    leases: Sequence[SignedLease],
    organization_id: uuid.UUID,
    property_id: uuid.UUID | None,
) -> list[SignedLease]:
    """The leases at ``property_id``, else the leases that name no house; every lease when no house is given.

    A payment the host placed under a house takes its receipt from that house's
    lease, not from the best lease overall. A lease that names no house (no house
    of its own, none on its listing) could be for any house, so it stands in only
    when no lease names this one; another house's lease never does.
    """
    if property_id is None:
        return list(leases)
    houses = {lease.id: await _lease_property_id(db, lease, organization_id) for lease in leases}
    here = [lease for lease in leases if houses[lease.id] == property_id]
    return here or [lease for lease in leases if houses[lease.id] is None]


async def lease_house_ids(
    db: AsyncSession, leases: Sequence[SignedLease], organization_id: uuid.UUID,
) -> dict[uuid.UUID, uuid.UUID | None]:
    """The house of each lease by lease id (``None`` when neither it nor its listing names one)."""
    return {lease.id: await _lease_property_id(db, lease, organization_id) for lease in leases}


async def houses_holding_date(
    db: AsyncSession,
    applicant: Applicant,
    organization_id: uuid.UUID,
    on: _dt.date,
    *,
    within_grace: bool = False,
    leases: Sequence[SignedLease] | None = None,
    house_of: Mapping[uuid.UUID, uuid.UUID | None] | None = None,
) -> set[uuid.UUID]:
    """The houses of every signed lease whose own term holds ``on``.

    With ``within_grace`` a lease also counts when ``on`` is inside its grace windows
    (a deposit before the start, a late payment after the end). ``leases`` are the
    applicant's leases and ``house_of`` their houses (``lease_house_ids``) when the caller already loaded them.
    """
    holds = lease_covers if within_grace else lease_term_holds
    houses: set[uuid.UUID] = set()
    for lease in leases if leases is not None else await applicant_leases(db, applicant, organization_id):
        if lease.status in LEASE_EXECUTED_STATUSES and holds(lease, on):
            property_id = (
                house_of[lease.id] if house_of is not None else await _lease_property_id(db, lease, organization_id)
            )
            if property_id:
                houses.add(property_id)
    return houses


async def resolve_inquiry_listing(
    db: AsyncSession,
    *,
    applicant: Applicant,
    organization_id: uuid.UUID,
) -> Listing | None:
    """Return the listing the applicant's inquiry came in through, or ``None``.

    The inquiry's listing must belong to the same organization. Inquiries used
    to accept any ``listing_id``, so an old row may still point at another
    tenant's listing; following it would put that listing on a new lease.
    A soft-deleted listing of the organization is still returned — the link
    is real, and rent attribution reads the property through it.
    """
    if applicant.inquiry_id is None:
        return None
    inquiry = await inquiry_repo.get_by_id(db, applicant.inquiry_id, organization_id)
    if inquiry is None or inquiry.listing_id is None:
        return None
    return await listing_repo.get_by_id(
        db, inquiry.listing_id, organization_id, include_deleted=True,
    )


async def resolve_inquiry_listing_id(
    db: AsyncSession,
    *,
    applicant: Applicant,
    organization_id: uuid.UUID,
) -> uuid.UUID | None:
    """The id of ``resolve_inquiry_listing``'s listing, or ``None``."""
    listing = await resolve_inquiry_listing(
        db, applicant=applicant, organization_id=organization_id,
    )
    return listing.id if listing is not None else None
