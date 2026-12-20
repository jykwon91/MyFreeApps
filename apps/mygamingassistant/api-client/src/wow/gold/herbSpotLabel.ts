import { placeLabel } from "../food/recipeSources";
import type { MobSpot } from "../types/recipeSources";

/** "Ziata'jai Ruins, Stranglethorn Vale (40, 60)": where to pick, with the map coordinates. */
export function herbSpotLabel(spot: MobSpot): string {
  return `${placeLabel(spot)} (${Math.round(spot.x)}, ${Math.round(spot.y)})`;
}
