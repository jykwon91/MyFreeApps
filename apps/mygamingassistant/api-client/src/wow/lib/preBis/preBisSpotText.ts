import { ENDPOINT_KIND, formatEndpoint } from "../../worldMap/trip";
import type { PreBisSpot } from "../../types/preBis/preBisWay";

/** "Subzone, Zone (x, y)". */
export function spotText(spot: PreBisSpot): string {
  return `${spot.subzone ? `${spot.subzone}, ` : ""}${spot.zoneName} (${spot.x}, ${spot.y})`;
}

/** The World Map on a place, with no directions (the phone's pre-BiS spots; the website opens directions). */
export function spotPlainMapHref(spot: PreBisSpot): string {
  const to = formatEndpoint({ kind: ENDPOINT_KIND.point, zoneId: spot.zoneId, x: spot.x, y: spot.y });
  return `/wow-forever/map?to=${encodeURIComponent(to)}`;
}

/** The World Map's directions to a place. */
export function spotMapHref(spot: PreBisSpot): string {
  return `${spotPlainMapHref(spot)}&dir=1`;
}
