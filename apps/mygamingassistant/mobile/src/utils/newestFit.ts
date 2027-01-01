import type { MapFit } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";

/** The zoom asked for last (a tie goes to the earlier in the list); null when none is waiting. */
export function newestFit(fits: readonly (MapFit | null)[]): MapFit | null {
  let newest: MapFit | null = null;
  for (const candidate of fits) {
    if (candidate && (newest === null || candidate.nonce > newest.nonce)) newest = candidate;
  }
  return newest;
}
