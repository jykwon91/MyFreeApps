"""Which stored files go with a property: the database cascades their rows, not the files."""
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.insurance.insurance_policy import InsurancePolicy
from app.models.insurance.insurance_policy_attachment import InsurancePolicyAttachment
from app.models.listings.listing import Listing
from app.models.listings.listing_blackout import ListingBlackout
from app.models.listings.listing_blackout_attachment import ListingBlackoutAttachment
from app.models.listings.listing_photo import ListingPhoto


async def list_storage_keys(db: AsyncSession, property_id: uuid.UUID) -> list[str]:
    """Files of the property's listings, their calendar entries and its
    insurance policies, soft-deleted records included."""
    queries = (
        select(ListingPhoto.storage_key)
        .join(Listing, ListingPhoto.listing_id == Listing.id)
        .where(Listing.property_id == property_id),
        select(ListingBlackoutAttachment.storage_key)
        .join(ListingBlackout, ListingBlackoutAttachment.listing_blackout_id == ListingBlackout.id)
        .join(Listing, ListingBlackout.listing_id == Listing.id)
        .where(Listing.property_id == property_id),
        select(InsurancePolicyAttachment.storage_key)
        .join(InsurancePolicy, InsurancePolicyAttachment.policy_id == InsurancePolicy.id)
        .where(InsurancePolicy.property_id == property_id),
    )
    keys: set[str] = set()
    for query in queries:
        keys.update((await db.scalars(query)).all())
    return sorted(keys)
