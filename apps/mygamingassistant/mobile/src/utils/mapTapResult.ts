import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import type { MapView, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { HIT_KIND, hitTestMap, isZoneView } from "@mygamingassistant/api-client/wow/worldMap/mapHitTest";
import { MAP_CANVAS } from "../constants/wowMap";
import type { MapFrame } from "../types/MapFrame";
import type { MapPinTarget } from "../types/MapPinTarget";
import type { MapTapResult } from "../types/MapTapResult";
import type { ScreenPoint } from "../types/ScreenPoint";
import { nearestTarget, screenToPicture } from "./worldMapScreen";

/** A pin or cluster within reach wins; else, on a continent or the world, the zone under the tap (as the website's click). */
export function mapTapResult(data: WorldMapData, map: MapView, pins: readonly MapPinTarget[], frame: MapFrame, view: MapViewport, at: ScreenPoint): MapTapResult {
  const pin = nearestTarget(pins, frame, view, at, MAP_CANVAS.hitRadius);
  if (pin && pin.members.length > 1) return { kind: "cluster", members: pin.members };
  if (pin) return { kind: "pin", id: pin.id };
  if (isZoneView(map)) return { kind: "clear" };
  const point = screenToPicture(frame, view, at);
  const hit = hitTestMap(data, map.id, point.x * 100, point.y * 100);
  return hit.kind === HIT_KIND.goTo && hit.target ? { kind: "map", mapId: hit.target.id } : { kind: "clear" };
}
