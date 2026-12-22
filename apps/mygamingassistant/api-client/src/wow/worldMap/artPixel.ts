import { MAP_H, MAP_W } from "../data/worldMap/mapViewer";
import type { ArtPixel } from "../types/mapLayers/artPixel";
import type { MapView, WorldPoint } from "../types/worldMap";
import { worldToMap } from "./mapGeometry";

/** A map percent point (0–100 across and down) as a pixel of the map art. */
export function percentToArtPixel(x: number, y: number): ArtPixel {
  return { px: (x / 100) * MAP_W, py: (y / 100) * MAP_H };
}

/** Where a world point falls on `map`'s art; null when the map can't place it. */
export function worldToArtPixel(map: MapView, world: WorldPoint): ArtPixel | null {
  const at = worldToMap(map, world);
  return at && percentToArtPixel(at.x, at.y);
}
