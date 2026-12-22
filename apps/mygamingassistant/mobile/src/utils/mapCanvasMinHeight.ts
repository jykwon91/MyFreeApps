import { MIN_TOUCH_TARGET } from "@platform/mobile";
import { MAP_CANVAS } from "../constants/wowMap";

/**
 * The least height the map keeps under its title bar, at any text size: room for the zoom buttons' column (with its
 * margins) above a card that covers its full share of the map.
 */
export function mapCanvasMinHeight(spacing: { xs: number; sm: number }): number {
  const zoomColumn = MAP_CANVAS.zoomButtonCount * MIN_TOUCH_TARGET + (MAP_CANVAS.zoomButtonCount - 1) * spacing.xs + 2 * spacing.sm;
  return zoomColumn / (1 - MAP_CANVAS.cardMaxShare);
}
