/** The diagonal stripes drawn over a hatched source, so it reads without colour. Shared by the website (CSS) and the phone (SVG). */
export const CALENDAR_HATCH = {
  angleDegrees: 45,
  /** Width of one stripe and of the gap after it. */
  stripePx: 4,
  /** Opacity of the stripe colour (the palette's label colour), over the source fill. */
  stripeOpacity: 0.18,
} as const;

/** Sources drawn with the hatch: operator-entered, as opposed to an imported channel. */
export const CALENDAR_HATCHED_SOURCES: readonly string[] = ["manual"];
