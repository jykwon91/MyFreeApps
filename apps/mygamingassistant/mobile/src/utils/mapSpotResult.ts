import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import type { MapView, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { formatCoord } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { HIT_KIND, hitTestMap } from "@mygamingassistant/api-client/wow/worldMap/mapHitTest";
import type { MapFrame } from "../types/MapFrame";
import type { MapTapResult } from "../types/MapTapResult";
import type { ScreenPoint } from "../types/ScreenPoint";
import { screenToPicture } from "./worldMapScreen";

/**
 * A tap while choosing a spot for the directions (the website's click in that mode): the spot under it on a zone map, whatever pins
 * are near; the map under it (a city drawn in its zone, a zone on a continent) opens, as it does on the website. Nothing else
 * does anything, so the world and continent maps never set a spot.
 */
export function mapSpotResult(data: WorldMapData, map: MapView, frame: MapFrame, view: MapViewport, at: ScreenPoint): MapTapResult {
  const point = screenToPicture(frame, view, at);
  const hit = hitTestMap(data, map.id, point.x * 100, point.y * 100);
  if (hit.kind === HIT_KIND.goTo && hit.target) return { kind: "map", mapId: hit.target.id };
  if (hit.kind === HIT_KIND.here) return { kind: "spot", x: Number(formatCoord(point.x * 100)), y: Number(formatCoord(point.y * 100)) };
  return { kind: "clear" };
}
