"""Where a place's identity comes from: an OpenStreetMap element, or typed in by the owner."""
from enum import StrEnum


class PlaceProvider(StrEnum):
    OSM = "osm"
    MANUAL = "manual"
