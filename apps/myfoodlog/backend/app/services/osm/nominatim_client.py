"""Typed place search through OpenStreetMap's Nominatim, asked for through the backend.

The request carries the query text and, when given, the rounded point to bias towards: no user id, no
cookies. Requests are spaced at one per second per process. Failures are logged by code only (never the
query, coordinates or names) and raised as ``OsmLookupError``.
"""
import logging
from collections.abc import Mapping

import httpx

from app.core.food_log_constants import MAX_LOOKUP_RESULTS, NOMINATIM_BIAS_DEGREES, NOMINATIM_URL
from app.schemas.food_log.place_candidate import PlaceCandidate
from app.services.osm import osm_place_mapper
from app.services.osm.coordinate_rounding import rounded
from app.services.osm.nominatim_throttle import NominatimThrottle, nominatim_throttle
from app.services.osm.osm_lookup_error import OsmLookupError

logger = logging.getLogger(__name__)

_SERVICE = "nominatim"


def _params(query: str, lat: float | None, lng: float | None) -> dict[str, str | int]:
    params: dict[str, str | int] = {
        "q": query, "format": "jsonv2", "extratags": 1, "limit": MAX_LOOKUP_RESULTS, "dedupe": 1,
    }
    if lat is not None and lng is not None:
        lat, lng = rounded(lat), rounded(lng)
        params["viewbox"] = f"{lng - NOMINATIM_BIAS_DEGREES},{lat + NOMINATIM_BIAS_DEGREES},{lng + NOMINATIM_BIAS_DEGREES},{lat - NOMINATIM_BIAS_DEGREES}"
        params["bounded"] = 0
    return params


async def search(
    http: httpx.AsyncClient,
    query: str,
    lat: float | None,
    lng: float | None,
    throttle: NominatimThrottle = nominatim_throttle,
) -> list[PlaceCandidate]:
    """Places matching ``query``; an empty list is a valid answer."""
    await throttle.wait_turn()
    try:
        response = await http.get(NOMINATIM_URL, params=_params(query, lat, lng))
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
        results = response.json()
        if not isinstance(results, list):
            raise TypeError
    except (ValueError, TypeError) as exc:
        logger.warning("osm lookup failed: service=%s code=bad_payload", _SERVICE)
        raise OsmLookupError(_SERVICE, "bad_payload") from exc
    found = [candidate for result in results if isinstance(result, Mapping) and (candidate := osm_place_mapper.from_nominatim(result)) is not None]
    return found[:MAX_LOOKUP_RESULTS]
