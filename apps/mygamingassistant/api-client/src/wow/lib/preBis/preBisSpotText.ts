import { ENDPOINT_KIND, formatEndpoint } from "../../worldMap/trip";
import type { PreBisSpot } from "../../types/preBis/preBisWay";

/** "Subzone, Zone (x, y)". */
export function spotText(spot: PreBisSpot): string {
  return `${spot.subzone ? `${spot.subzone}, ` : ""}${spot.zoneName} (${spot.x}, ${spot.y})`;
}

/** The World Map's directions to a place. */
export function spotMapHref(spot: PreBisSpot): string {
  const to = formatEndpoint({ kind: ENDPOINT_KIND.point, zoneId: spot.zoneId, x: spot.x, y: spot.y });
  return `/wow-forever/map?to=${encodeURIComponent(to)}&dir=1`;
}
