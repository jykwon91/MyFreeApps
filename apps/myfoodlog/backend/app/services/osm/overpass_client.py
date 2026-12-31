"""Nearby restaurants from OpenStreetMap's Overpass API, asked for through the backend.

The request carries the rounded point and a radius, nothing else: no user id, no cookies. Failures are
logged by code only (never coordinates or names) and raised as ``OsmLookupError``.
"""
import logging
import math
from collections.abc import Mapping

import httpx

from app.core.food_log_constants import (
    EARTH_RADIUS_METERS,
    MAX_LOOKUP_RESULTS,
    OVERPASS_EATING_PLACES,
    OVERPASS_QUERY_TIMEOUT_SECONDS,
    OVERPASS_URL,
    ROUNDING_MARGIN_METERS,
)
from app.schemas.food_log.place_candidate import PlaceCandidate
from app.services.osm import osm_place_mapper
from app.services.osm.coordinate_rounding import rounded
from app.services.osm.osm_lookup_error import OsmLookupError

logger = logging.getLogger(__name__)

_SERVICE = "overpass"


def build_query(lat: float, lng: float, radius_meters: int) -> str:
    return (
        f"[out:json][timeout:{OVERPASS_QUERY_TIMEOUT_SECONDS}];"
        f'nwr(around:{radius_meters},{lat},{lng})["amenity"~"^({OVERPASS_EATING_PLACES})$"]["name"];'
        f"out center {MAX_LOOKUP_RESULTS * 2};"
    )


def _distance_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((phi2 - phi1) / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 2 * EARTH_RADIUS_METERS * math.asin(math.sqrt(a))


async def nearby(http: httpx.AsyncClient, lat: float, lng: float, radius_meters: int) -> list[PlaceCandidate]:
    """Eating places within ``radius_meters`` of the point, nearest first; an empty list is a valid answer.

    Only the rounded point leaves the server, with a radius widened by the rounding error; the answer is then
    cut to the true radius and ordered by the true distance here, where the true point is known.
    """
    sent_radius = radius_meters + ROUNDING_MARGIN_METERS
    try:
        response = await http.post(OVERPASS_URL, data={"data": build_query(rounded(lat), rounded(lng), sent_radius)})
    except httpx.TimeoutException as exc:
        logger.warning("osm lookup failed: service=%s code=timeout", _SERVICE)
        raise OsmLookupError(_SERVICE, "timeout") from exc
    except httpx.HTTPError as exc:
        logger.warning("osm lookup failed: service=%s code=network", _SERVICE)
        raise OsmLookupError(_SERVICE, "network") from exc
    if response.status_code != httpx.codes.OK:
        code = f"http_{response.status_code}"
        logger.warning("osm lookup failed: service=%s code=%s", _SERVICE, code)
        raise OsmLookupError(_SERVICE, code)
    try:
        elements = response.json()["elements"]
        if not isinstance(elements, list):
            raise TypeError
    except (ValueError, KeyError, TypeError) as exc:
        logger.warning("osm lookup failed: service=%s code=bad_payload", _SERVICE)
        raise OsmLookupError(_SERVICE, "bad_payload") from exc
    found = [candidate for element in elements if isinstance(element, Mapping) and (candidate := osm_place_mapper.from_overpass(element)) is not None]
    by_distance = sorted(((_distance_meters(lat, lng, place.lat, place.lng), place) for place in found), key=lambda pair: pair[0])
    return [place for distance, place in by_distance if distance <= radius_meters][:MAX_LOOKUP_RESULTS]
