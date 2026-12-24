import type { WorldMapData, WorldPoint } from "../types/worldMap";
import { commonMap } from "./trip";
import type { MapFit, MapRoute } from "./mapLayers";

function fitOf(data: WorldMapData, a: number, b: number, points: readonly WorldPoint[], nonce: number): MapFit | null {
  const mapId = commonMap(data, a, b, points);
  return data.maps.has(mapId) ? { mapId, points, nonce } : null;
}

/** Where the map looks to show the whole trip: the smallest map holding A, B and every stop. Null before the trip has a start. */
export function routeFit(data: WorldMapData, route: MapRoute, nonce: number): MapFit | null {
  if (!route.origin) return null;
  const points = [route.origin.world, route.destination.world, ...route.stops.map((stop) => stop.world)];
  return fitOf(data, route.origin.zoneId, route.destination.zoneId, points, nonce);
}

/** Where the map looks for a trip with no route to draw (no start yet, or nothing connects the ends): the destination's own map. */
export function destinationFit(data: WorldMapData, route: MapRoute, nonce: number): MapFit | null {
  const mapId = route.destination.zoneId;
  return data.maps.has(mapId) ? { mapId, points: [], nonce } : null;
}

/** Where the map looks to show one step's leg (1-based): the smallest map holding the previous stop (or A), the step's end and its path. */
export function legFit(data: WorldMapData, route: MapRoute, step: number, nonce: number): MapFit | null {
  const stop = route.stops.find((each) => each.number === step);
  const before = step <= 1 ? route.origin : (route.stops.find((each) => each.number === step - 1) ?? null);
  if (!stop || !before) return null;
  return fitOf(data, before.zoneId, stop.zoneId, [before.world, ...(stop.path ?? []), stop.world], nonce);
}
