import { MAP_MIN_DELTA, MAP_PADDING_SHARE } from "../constants/map";
import type { MapPin } from "../types/MapPin";
import type { MapRegion } from "../types/MapRegion";

/** The region that shows every pin with some room round them, never closer than a few blocks. Null with no pins. */
export function regionFor(pins: readonly MapPin[]): MapRegion | null {
  if (pins.length === 0) return null;
  const latitudes = pins.map((pin) => pin.latitude);
  const longitudes = pins.map((pin) => pin.longitude);
  const south = Math.min(...latitudes);
  const north = Math.max(...latitudes);
  const west = Math.min(...longitudes);
  const east = Math.max(...longitudes);
  return {
    latitude: (south + north) / 2,
    longitude: (west + east) / 2,
    latitudeDelta: Math.max((north - south) * MAP_PADDING_SHARE, MAP_MIN_DELTA),
    longitudeDelta: Math.max((east - west) * MAP_PADDING_SHARE, MAP_MIN_DELTA),
  };
}
