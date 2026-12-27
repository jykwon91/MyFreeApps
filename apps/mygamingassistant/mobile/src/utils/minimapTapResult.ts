import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import type { MapZone } from "@mygamingassistant/api-client/types/game";
import { MINIMAP_PIN } from "../constants/minimap";
import type { MapFrame } from "../types/MapFrame";
import type { MinimapCluster } from "../types/MinimapCluster";
import type { MinimapTapResult } from "../types/MinimapTapResult";
import type { ScreenPoint } from "../types/ScreenPoint";
import { polygonContains } from "./polygonContains";
import { pictureToScreen, screenToPicture } from "./worldMapScreen";

/** A pin or badge within reach of the tap wins (the nearest, if several are); else the zone under it; else nothing. */
export function minimapTapResult(clusters: readonly MinimapCluster[], zones: readonly MapZone[], frame: MapFrame, view: MapViewport, at: ScreenPoint): MinimapTapResult {
  let nearest: MinimapCluster | null = null;
  let nearestDistance = MINIMAP_PIN.hitRadius;
  for (const cluster of clusters) {
    const spot = pictureToScreen(frame, view, cluster.x, cluster.y);
    const distance = Math.hypot(spot.x - at.x, spot.y - at.y);
    if (distance <= nearestDistance) {
      nearest = cluster;
      nearestDistance = distance;
    }
  }
  if (nearest && nearest.pins.length > 1) return { kind: "cluster", pins: nearest.pins };
  if (nearest) return { kind: "pin", lineupId: nearest.pins[0].lineupId };
  const point = screenToPicture(frame, view, at);
  const zone = zones.find((each) => polygonContains(each.polygon_points, point));
  return zone ? { kind: "zone", zone } : { kind: "none" };
}
