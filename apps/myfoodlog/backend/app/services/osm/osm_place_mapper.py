"""OpenStreetMap elements to our place shape. Anything without a name or a position is dropped."""
from collections.abc import Mapping
from typing import Any

from app.core.food_log_constants import (
    PLACE_ADDRESS_MAX_LENGTH,
    PLACE_CUISINE_MAX_LENGTH,
    PLACE_NAME_MAX_LENGTH,
    PLACE_PROVIDER_REF_MAX_LENGTH,
)
from app.core.place_provider import PlaceProvider
from app.schemas.food_log.place_candidate import PlaceCandidate

_OSM_TYPES = frozenset({"node", "way", "relation"})
_ADDRESS_KEYS = ("addr:housenumber", "addr:street", "addr:city")


def _clean(value: object, limit: int) -> str | None:
    if not isinstance(value, str):
        return None
    text = " ".join(value.split())
    return text[:limit] or None


def _cuisine(raw: object) -> str | None:
    """``italian;pizza`` becomes ``italian, pizza``."""
    text = _clean(raw, PLACE_CUISINE_MAX_LENGTH)
    return text.replace(";", ", ").replace("_", " ") if text else None


def _candidate(
    osm_type: object, osm_id: object, name: str | None, address: str | None, cuisine: str | None, lat: object, lng: object,
) -> PlaceCandidate | None:
    ref = f"{osm_type}/{osm_id}"
    if osm_type not in _OSM_TYPES or not isinstance(osm_id, int) or len(ref) > PLACE_PROVIDER_REF_MAX_LENGTH:
        return None
    if name is None or not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)):
        return None
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        return None
    return PlaceCandidate(
        provider=PlaceProvider.OSM.value,
        provider_ref=ref,
        name=name,
        address=address,
        cuisine=cuisine,
        lat=float(lat),
        lng=float(lng),
    )


def from_overpass(element: Mapping[str, Any]) -> PlaceCandidate | None:
    tags = element.get("tags")
    if not isinstance(tags, Mapping):
        return None
    centre = element.get("center") if isinstance(element.get("center"), Mapping) else element
    street = " ".join(str(tags[key]) for key in _ADDRESS_KEYS[:2] if tags.get(key))
    city = tags.get(_ADDRESS_KEYS[2])
    address = _clean(", ".join(part for part in (street, str(city) if city else "") if part), PLACE_ADDRESS_MAX_LENGTH)
    return _candidate(
        element.get("type"),
        element.get("id"),
        _clean(tags.get("name"), PLACE_NAME_MAX_LENGTH),
        address,
        _cuisine(tags.get("cuisine")),
        centre.get("lat"),
        centre.get("lon"),
    )


def from_nominatim(result: Mapping[str, Any]) -> PlaceCandidate | None:
    display = result.get("display_name") if isinstance(result.get("display_name"), str) else ""
    name = _clean(result.get("name"), PLACE_NAME_MAX_LENGTH) or _clean(display.split(",")[0], PLACE_NAME_MAX_LENGTH)
    extratags = result.get("extratags") if isinstance(result.get("extratags"), Mapping) else {}
    try:
        lat, lng = float(result["lat"]), float(result["lon"])
    except (KeyError, TypeError, ValueError):
        return None
    return _candidate(
        result.get("osm_type"),
        result.get("osm_id"),
        name,
        _clean(display, PLACE_ADDRESS_MAX_LENGTH),
        _cuisine(extratags.get("cuisine")),
        lat,
        lng,
    )
