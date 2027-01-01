import type { MapZone } from "@mygamingassistant/api-client/types/game";
import type { ScreenPoint } from "../types/ScreenPoint";
import { polygonContains } from "./polygonContains";

/** The zone a point is in. Overlapping zones are drawn in list order, so the last one is on top, and a tap lands on it as a click does on the website. */
export function zoneAtPoint(zones: readonly MapZone[], point: ScreenPoint): MapZone | null {
  for (let index = zones.length - 1; index >= 0; index--) {
    if (polygonContains(zones[index].polygon_points, point)) return zones[index];
  }
  return null;
}
