"""Resolve the property address printed on a rent receipt.

Split out of ``receipt_service`` so that module stays under the file-size
growth guard. The walk is applicant → signed_lease → its house (else its
listing's house), with
the tenant's originating inquiry standing in when a lease carries no
``listing_id`` (see ``listing_resolution``).
"""
from __future__ import annotations

import datetime as _dt
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.leases.signed_lease import SignedLease
from app.repositories.applicants import applicant_repo
from app.repositories.leases import signed_lease_repo
from app.repositories.listings import listing_repo
from app.repositories.properties import property_repo
from app.services.leases.lease_selection import leases_for_date
from app.services.leases.listing_resolution import leases_at_house, resolve_inquiry_listing_id

ADDRESS_FALLBACK = "Address on file"


async def resolve_property_address(
    db: AsyncSession,
    *,
    applicant_id: uuid.UUID,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    on: _dt.date,
    property_id: uuid.UUID | None = None,
) -> tuple[str, uuid.UUID | None]:
    """Walk applicant → signed_lease → listing → property to get the address.

    The lease is the one ``lease_selection.leases_for_date`` picks for ``on``,
    the payment's date: the same choice that files the rent under a property.
    When the payment is already placed under a house (``property_id``), only
    that house's leases are considered, so the receipt names the house the rent
    was filed under.

    Returns ``(address_string, signed_lease_id)``.  The address is best-effort
    — if the chain is broken at any point, a fallback string is returned.

    When no lease names an address, a payment placed under a house prints that house's own address, or
    ``ADDRESS_FALLBACK`` when it has none: never another house's.

    With no house on the payment, a lease carrying no ``listing_id`` falls back to the listing the tenant's
    inquiry came in through, so the receipt still prints the real address
    instead of "Address on file".
    """
    leases = leases_for_date(
        await leases_at_house(
            db,
            await signed_lease_repo.list_for_applicant(
                db, user_id=user_id, organization_id=organization_id, applicant_id=applicant_id,
            ),
            organization_id,
            property_id,
        ),
        on,
    )
    lease_id = leases[0].id if leases else None
    for lease in leases:
        address = await _lease_property_address(db, lease=lease, organization_id=organization_id)
        if address:
            return address, lease.id

    if property_id is not None:
        address = await _property_address(db, property_id=property_id, organization_id=organization_id)
        if address:
            return address, lease_id
        # The inquiry's listing is at this house (then it has no address either) or at another one.
        return ADDRESS_FALLBACK, lease_id

    applicant = await applicant_repo.get(
        db,
        applicant_id=applicant_id,
        organization_id=organization_id,
        user_id=user_id,
    )
    if applicant is not None:
        listing_id = await resolve_inquiry_listing_id(
            db, applicant=applicant, organization_id=organization_id,
        )
        if listing_id is not None:
            address = await property_address_for_listing(
                db, listing_id=listing_id, organization_id=organization_id,
            )
            if address:
                return address, lease_id
    return ADDRESS_FALLBACK, lease_id


async def _lease_property_address(
    db: AsyncSession, *, lease: SignedLease, organization_id: uuid.UUID,
) -> str | None:
    """The address of the house the lease records, else of its listing's house."""
    if lease.property_id:
        address = await _property_address(db, property_id=lease.property_id, organization_id=organization_id)
        if address:
            return address
    if not lease.listing_id:
        return None
    return await property_address_for_listing(
        db, listing_id=lease.listing_id, organization_id=organization_id,
    )


async def property_address_for_listing(
    db: AsyncSession,
    *,
    listing_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> str | None:
    """Return the address of the property behind a listing, if both resolve."""
    listing = await listing_repo.get_by_id(db, listing_id, organization_id)
    if listing is None or not listing.property_id:
        return None
    return await _property_address(db, property_id=listing.property_id, organization_id=organization_id)


async def _property_address(
    db: AsyncSession, *, property_id: uuid.UUID, organization_id: uuid.UUID,
) -> str | None:
    prop = await property_repo.get_by_id(db, property_id, organization_id=organization_id)
    if prop is None or not prop.address:
        return None
    return prop.address
