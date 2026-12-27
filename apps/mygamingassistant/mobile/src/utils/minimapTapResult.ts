import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import type { MapZone } from "@mygamingassistant/api-client/types/game";
import { MINIMAP_PIN } from "../constants/minimap";
import type { MapFrame } from "../types/MapFrame";
import type { MinimapCluster } from "../types/MinimapCluster";
import type { MinimapTapResult } from "../types/MinimapTapResult";
import type { ScreenPoint } from "../types/ScreenPoint";
import { clusterLineups } from "./minimapPins";
import { zoneAtPoint } from "./zoneAtPoint";
import { pictureToScreen, screenToPicture } from "./worldMapScreen";

/** A pin or badge within reach of the tap wins (the nearest, if several are; a badge only where it holds several lineups, as one lineup's stand and target pins can share a spot); else the zone on top under it; else nothing. */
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
  if (nearest && clusterLineups(nearest.pins).length > 1) return { kind: "cluster", pins: nearest.pins };
  if (nearest) return { kind: "pin", lineupId: nearest.pins[0].lineupId };
  const point = screenToPicture(frame, view, at);
  const zone = zoneAtPoint(zones, point);
  return zone ? { kind: "zone", zone } : { kind: "none" };
}
