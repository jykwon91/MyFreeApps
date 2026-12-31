"""Nearby and typed place lookups on OpenStreetMap, through the backend.

Each lookup spends one of the day's ``places`` units first (committed on its own, so concurrent requests
count), then asks OpenStreetMap; a lookup that fails gives the unit back. Nothing is stored: the owner confirms
a result with ``POST /places``.
"""
import uuid
from datetime import date

import httpx
from platform_shared.repositories.daily_quota_repo import utc_today

from app.core.daily_cap_reached_error import DailyCapReachedError
from app.core.food_log_constants import DEFAULT_NEARBY_RADIUS_METERS, OSM_ATTRIBUTION
from app.core.usage_bucket import UsageBucket
from app.db.session import unit_of_work
from app.schemas.food_log.place_lookup_response import PlaceLookupResponse
from app.services.food_log import daily_cap_service
from app.services.osm import nominatim_client, overpass_client
from app.services.osm.osm_lookup_error import OsmLookupError


async def _charge(user_id: uuid.UUID) -> date:
    """Spend one unit of today's cap, committed on its own; returns the day it was spent on."""
    day = utc_today()
    async with unit_of_work() as db:
        if not await daily_cap_service.try_charge(db, user_id, UsageBucket.PLACES):
            raise DailyCapReachedError
    return day


async def _refund(user_id: uuid.UUID, day: date) -> None:
    async with unit_of_work() as db:
        await daily_cap_service.release(db, user_id, UsageBucket.PLACES, day)


async def nearby(
    user_id: uuid.UUID, http: httpx.AsyncClient, lat: float, lng: float, radius_meters: int = DEFAULT_NEARBY_RADIUS_METERS,
) -> PlaceLookupResponse:
    day = await _charge(user_id)
    try:
        items = await overpass_client.nearby(http, lat, lng, radius_meters)
    except OsmLookupError:
        await _refund(user_id, day)
        raise
    return PlaceLookupResponse(items=items, attribution=OSM_ATTRIBUTION)


async def search(
    user_id: uuid.UUID, http: httpx.AsyncClient, query: str, lat: float | None, lng: float | None,
) -> PlaceLookupResponse:
    day = await _charge(user_id)
    try:
        items = await nominatim_client.search(http, query, lat, lng)
    except OsmLookupError:
        await _refund(user_id, day)
        raise
    return PlaceLookupResponse(items=items, attribution=OSM_ATTRIBUTION)
