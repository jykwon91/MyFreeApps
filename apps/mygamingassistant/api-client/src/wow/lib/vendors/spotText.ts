import { placeLabel } from "../../food/recipeSources";

/** "The Headland, Alterac Mountains · 39.4, 81.7". */
export function spotText(spot: { subzone: string; zoneName: string; x: number; y: number }): string {
  return `${placeLabel(spot)} · ${spot.x.toFixed(1)}, ${spot.y.toFixed(1)}`;
}
