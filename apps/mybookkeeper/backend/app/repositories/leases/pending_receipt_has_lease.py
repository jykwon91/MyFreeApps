"""SQL twin of ``listing_resolution.leases_at_house`` for the pending list's "has a lease" flag.

The list must show the blocker the send will raise, so it asks the same question: does the tenant
have a lease at the house the payment is filed under, or else one that names no house (when a lease names the house too, either makes it true). A lease's
house is its own, else its listing's.
"""
import uuid

from sqlalchemy import ColumnElement, Select, and_, exists, func, or_, select
from sqlalchemy.orm import aliased

from app.models.leases.signed_lease import SignedLease
from app.models.listings.listing import Listing
from app.models.transactions.transaction import Transaction


def _tenants_leases_with_house(
    user_id: uuid.UUID, organization_id: uuid.UUID,
) -> tuple[Select[tuple[uuid.UUID]], ColumnElement[uuid.UUID | None]]:
    lease, listing = aliased(SignedLease), aliased(Listing)
    house = func.coalesce(lease.property_id, listing.property_id)
    stmt = (
        select(lease.id)
        .outerjoin(listing, and_(listing.id == lease.listing_id, listing.organization_id == organization_id))
        .where(
            lease.applicant_id == Transaction.applicant_id,
            lease.user_id == user_id,
            lease.organization_id == organization_id,
            lease.deleted_at.is_(None),
        )
    )
    return stmt, house


def has_lease_for_payment(user_id: uuid.UUID, organization_id: uuid.UUID) -> ColumnElement[bool]:
    """True when the payment's tenant has a lease the receipt can be filed under (the correlated payment is ``Transaction``)."""
    stmt, house = _tenants_leases_with_house(user_id, organization_id)
    return exists(stmt.where(or_(
        Transaction.property_id.is_(None), house == Transaction.property_id, house.is_(None),
    )))
