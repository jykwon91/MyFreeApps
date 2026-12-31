import type { Place } from "@myfoodlog/api-client/types/place/place";
import type { MapPin } from "../types/MapPin";

/** The places that can be drawn (a place typed in has no position), and how many can't. */
export function mapPinsOf(places: readonly Place[]): { pins: MapPin[]; unmapped: number } {
  const pins: MapPin[] = [];
  for (const place of places) {
    if (place.lat === null || place.lng === null) continue;
    pins.push({ id: place.id, name: place.name, latitude: place.lat, longitude: place.lng, listState: place.list_state });
  }
  return { pins, unmapped: places.length - pins.length };
}
