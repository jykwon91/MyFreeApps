import { MIN_TOUCH_TARGET } from "@platform/mobile";
import { MAP_CANVAS } from "../constants/wowMap";

interface MapSpacing {
  xs: number;
  sm: number;
}

/** The zoom buttons' column at the map's bottom right, with its margin above and below. */
export function mapZoomColumnHeight(spacing: MapSpacing): number {
  return MAP_CANVAS.zoomButtonCount * MIN_TOUCH_TARGET + (MAP_CANVAS.zoomButtonCount - 1) * spacing.xs + 2 * spacing.sm;
}

/** The least height the map keeps under its title bar, at any text size: room for the zoom column above a card that covers its full share. */
export function mapCanvasMinHeight(spacing: MapSpacing): number {
  return mapZoomColumnHeight(spacing) / (1 - MAP_CANVAS.cardMaxShare);
}

/**
 * The most of the map a picked place's card may cover: its share of the map, and never so much that the zoom column
 * (which sits above the card) runs off the map's top. The card sits `spacing.sm` above the home indicator's strip.
 */
export function mapCardMaxHeight(canvasHeight: number, bottomInset: number, spacing: MapSpacing): number {
  const roomBelowColumn = canvasHeight - bottomInset - spacing.sm - mapZoomColumnHeight(spacing);
  return Math.max(0, Math.min(canvasHeight * MAP_CANVAS.cardMaxShare, roomBelowColumn));
}
