import { OWN_PLACES_SHOWN } from "../constants/logVisit";

/** The places whose name contains what was typed, ignoring case; the first few when nothing was typed. */
export function matchingPlaces<T extends { name: string }>(places: readonly T[], query: string): T[] {
  const wanted = query.trim().toLowerCase();
  if (wanted === "") return places.slice(0, OWN_PLACES_SHOWN);
  return places.filter((place) => place.name.toLowerCase().includes(wanted)).slice(0, OWN_PLACES_SHOWN);
}
