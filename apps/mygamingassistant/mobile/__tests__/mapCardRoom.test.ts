import { spacing } from "@platform/mobile";
import { MAP_CANVAS } from "../src/constants/wowMap";
import { mapCanvasMinHeight, mapCardMaxHeight, mapZoomColumnHeight } from "../src/utils/mapCanvasMinHeight";

describe("how much of the map a picked place's card may cover", () => {
  const BOTTOM_INSET = 34;
  // What the card leaves showing above it: the canvas less the card, its gap and the home indicator's strip.
  const above = (canvas: number) => canvas - mapCardMaxHeight(canvas, BOTTOM_INSET, spacing) - BOTTOM_INSET - spacing.sm;

  it("always leaves the zoom buttons' column showing above it, however short the map is", () => {
    // The shortest map that can show the column at all is the column, the home indicator's strip and the card's gap.
    const shortest = mapZoomColumnHeight(spacing) + BOTTOM_INSET + spacing.sm;
    for (const canvas of [mapCanvasMinHeight(spacing), 300, 250, shortest]) expect(above(canvas)).toBeGreaterThanOrEqual(mapZoomColumnHeight(spacing));
  });

  it("takes no more than its share of a tall map", () => {
    expect(mapCardMaxHeight(1000, BOTTOM_INSET, spacing)).toBe(1000 * MAP_CANVAS.cardMaxShare);
  });

  it("is never negative on a map too short for the column", () => {
    expect(mapCardMaxHeight(mapZoomColumnHeight(spacing), BOTTOM_INSET, spacing)).toBe(0);
  });
});
