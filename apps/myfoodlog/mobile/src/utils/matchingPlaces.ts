import type { Place } from "@myfoodlog/api-client/types/place/place";

/** How many of the owner's places are offered before they type anything. */
export const OWN_PLACES_SHOWN = 5;

/** The places whose name contains what was typed, ignoring case; the newest few when nothing was typed. */
export function matchingPlaces(places: readonly Place[], query: string): Place[] {
  const wanted = query.trim().toLowerCase();
  if (wanted === "") return places.slice(0, OWN_PLACES_SHOWN);
  return places.filter((place) => place.name.toLowerCase().includes(wanted)).slice(0, OWN_PLACES_SHOWN);
}
