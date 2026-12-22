import { FIT_FILL, FOCUS_SCALE } from "../data/worldMap/mapViewer";
import type { MapView, WorldPoint } from "../types/worldMap";
import { worldToMap } from "./mapGeometry";

/** Where a map zooms to show some points: the centre as 0..1 across / down the picture, and the zoom (1 = whole map). */
export interface FitTarget {
  x: number;
  y: number;
  scale: number;
}

/**
 * The zoom that shows every point on this map: one point is zoomed in on ("show on map"), several fill
 * `FIT_FILL` of the map. Null when none of them is on it: show the whole map.
 */
export function fitTarget(map: MapView, points: readonly WorldPoint[], maxScale: number = FOCUS_SCALE): FitTarget | null {
  const onMap = points.flatMap((p) => worldToMap(map, p) ?? []);
  if (!onMap.length) return null;
  const xs = onMap.map((p) => p.x / 100);
  const ys = onMap.map((p) => p.y / 100);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  return {
    x: (Math.max(...xs) + Math.min(...xs)) / 2,
    y: (Math.max(...ys) + Math.min(...ys)) / 2,
    scale: Math.max(1, Math.min(maxScale, FIT_FILL / span)),
  };
}
