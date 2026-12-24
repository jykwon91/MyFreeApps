/** The trip drawn on the map, in points on the screen (the shared `ROUTE_STROKE` and `ROUTE_LEG_DASH` give the lines' widths and dashes). */
export const MAP_ROUTE = {
  stopRadius: 11,
  stopNumberSize: 12,
  /** How far below a mark's middle its digit's or letter's baseline sits, to centre it. */
  markTextDrop: 4,
  endRadius: 13,
  endLetterSize: 13,
  nameSize: 13,
  nameGap: 4,
  markStrokeWidth: 2.5,
} as const;

/** Like the website's route: a white line over a dark halo, amber where highlighted; amber numbered stops, A green, B red. */
export const MAP_ROUTE_COLORS = {
  leg: "#ffffff",
  highlight: "#fcd34d",
  halo: "rgba(0, 0, 0, 0.6)",
  stopFill: "#fbbf24",
  stopStroke: "rgba(0, 0, 0, 0.7)",
  stopText: "#000000",
  start: "#059669",
  end: "#dc2626",
  endText: "#ffffff",
  endRing: "#ffffff",
} as const;
