"""Files attached to a booking, listing or policy are deleted from storage when the record goes."""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import date
from decimal import Decimal
from unittest.mock import AsyncMock

import httpx
import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.models.insurance.insurance_policy import InsurancePolicy
from app.models.insurance.insurance_policy_attachment import InsurancePolicyAttachment
from app.models.listings.channel import Channel
from app.models.listings.channel_listing import ChannelListing
from app.models.listings.listing import Listing
from app.models.listings.listing_blackout import ListingBlackout
from app.models.listings.listing_blackout_attachment import ListingBlackoutAttachment
from app.models.listings.listing_photo import ListingPhoto
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrgRole
from app.models.properties.property import Property
from app.models.user.user import User
from app.repositories import channel_listing_repo
from app.services.listings import channel_listing_service, channel_sync_service
from app.services.properties import property_service

pytestmark = pytest.mark.asyncio

_SERVICES = (channel_listing_service, channel_sync_service, property_service)
_EMPTY_FEED = b"BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//T//T//EN\r\nEND:VCALENDAR\r\n"


@pytest.fixture(autouse=True)
def removed(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> AsyncMock:
    @asynccontextmanager
    async def _on() -> AsyncIterator[AsyncSession]:
        yield db
        await db.flush()

    cleanup = AsyncMock()
    for service in _SERVICES:
        monkeypatch.setattr(service, "unit_of_work", _on)
        monkeypatch.setattr(service, "get_storage", lambda: None)
        monkeypatch.setattr(service, "delete_stored_files", cleanup)
    return cleanup


def _removed_keys(cleanup: AsyncMock) -> list[str]:
    return [key for call in cleanup.await_args_list for key in call.args[1]]


@pytest_asyncio.fixture()
async def channel_listing(db: AsyncSession, test_user: User, test_org: Organization) -> ChannelListing:
    """A listing with a photo, and a file on a future booking of each of two channels."""
    owner = {"organization_id": test_org.id, "user_id": test_user.id}
    db.add_all([
        Channel(id=c, name=c, supports_ical_export=True, supports_ical_import=True) for c in ("airbnb", "vrbo")
    ])
    house = Property(id=uuid.uuid4(), name="House", **owner)
    db.add(house)
    await db.flush()
    listing = Listing(
        id=uuid.uuid4(), property_id=house.id, title="Room", monthly_rate=Decimal("1500.00"),
        room_type="private_room", private_bath=False, parking_assigned=False, furnished=True,
        status="active", amenities=[], pets_on_premises=False, **owner,
    )
    policy = InsurancePolicy(id=uuid.uuid4(), property_id=house.id, policy_name="Landlord", **owner)
    db.add_all([listing, policy])
    await db.flush()
    db.add(ListingPhoto(id=uuid.uuid4(), listing_id=listing.id, storage_key="photo", display_order=0))
    db.add(InsurancePolicyAttachment(
        id=uuid.uuid4(), policy_id=policy.id, storage_key="policy-file", filename="p.pdf",
        content_type="application/pdf", size_bytes=1, kind="policy_document", uploaded_by_user_id=test_user.id,
    ))
    for source in ("airbnb", "vrbo"):
        booking = ListingBlackout(
            id=uuid.uuid4(), listing_id=listing.id, source=source, source_event_id="uid-1",
            starts_on=date(2099, 7, 1), ends_on=date(2099, 7, 5),
        )
        db.add(booking)
        await db.flush()
        db.add(ListingBlackoutAttachment(
            listing_blackout_id=booking.id, storage_key=f"{source}-file", filename="f.pdf",
            content_type="application/pdf", size_bytes=1, uploaded_by_user_id=test_user.id,
        ))
    created = await channel_listing_repo.create(
        db, listing_id=listing.id, channel_id="airbnb", external_url="https://airbnb.com/x", external_id=None,
        ical_import_url="https://airbnb.com/cal.ics", ical_import_secret_token=None,
    )
    await db.flush()
    return created


async def test_a_cancelled_bookings_files_are_deleted(
    channel_listing: ChannelListing, removed: AsyncMock, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(channel_sync_service, "_fetch", AsyncMock(return_value=_EMPTY_FEED))
    async with httpx.AsyncClient() as client:
        await channel_sync_service.poll_one(channel_listing, client=client)

    assert _removed_keys(removed) == ["airbnb-file"]


async def test_removing_a_channel_deletes_its_bookings_files(
    channel_listing: ChannelListing, test_org: Organization, test_user: User, removed: AsyncMock,
) -> None:
    await channel_listing_service.delete_channel_listing(test_org.id, test_user.id, channel_listing.id)

    assert _removed_keys(removed) == ["airbnb-file"]


async def test_deleting_a_property_deletes_every_file_that_goes_with_it(
    db: AsyncSession, channel_listing: ChannelListing, test_org: Organization, test_user: User, removed: AsyncMock,
) -> None:
    listing = await db.get_one(Listing, channel_listing.listing_id)
    ctx = RequestContext(organization_id=test_org.id, user_id=test_user.id, org_role=OrgRole.OWNER)

    assert await property_service.delete_property(ctx, listing.property_id)

    assert sorted(_removed_keys(removed)) == ["airbnb-file", "photo", "policy-file", "vrbo-file"]
