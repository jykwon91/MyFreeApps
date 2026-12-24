export const DIRECTIONS_TEST_IDS = {
  view: "wow-map-directions",
  fields: "wow-map-directions-fields",
  from: "wow-map-directions-from",
  to: "wow-map-directions-to",
  swap: "wow-map-directions-swap",
  flights: "wow-map-directions-flights",
  flightList: "wow-map-directions-flight-list",
  body: "wow-map-directions-body",
  steps: "wow-map-directions-steps",
  step: "wow-map-directions-step",
  skeleton: "wow-map-directions-skeleton",
  skeletonStep: "wow-map-directions-skeleton-step",
  sketch: "wow-map-directions-sketch",
  insideLine: "wow-map-directions-inside-line",
} as const;

/** The phone's own words for directions; those the website says too are in the shared `DIRECTIONS_COPY`. */
export const DIRECTIONS_MESSAGES = {
  stepLabel: (number: number, total: number, text: string) => `Step ${number} of ${total}: ${text}`,
  locationSet: (title: string) => `Your location is now ${title}`,
  routeEnds: (from: string, to: string) => `From ${from}, to ${to}`,
  insideLineLabel: (number: number, text: string) => `${number}. ${text}`,
} as const;

/** The most of the screen's height the heading and the From / To boxes take before they scroll (at the largest text sizes). */
export const DIRECTIONS_FIELDS_MAX_SHARE = 0.5;

/** How many steps the loading outline draws. */
export const DIRECTIONS_SKELETON_STEPS = 3;

/** Step icon size, number badge size. */
export const DIRECTION_STEP_ICON_SIZE = 18;
export const DIRECTION_STEP_BADGE_SIZE = 28;

/** The inside-building sketch: its tallest, and its strokes and marks in the drawing's own units (one unit is 1% of its longer side). */
export const SKETCH_MAX_HEIGHT = 320;
export const SKETCH_ROUTE_STROKE_UNITS = 0.7;
export const SKETCH_HIGHLIGHT_STROKE_UNITS = 1.6;
export const SKETCH_MARK_UNITS = 3.4;
export const SKETCH_MARK_STROKE_UNITS = 0.5;
export const SKETCH_END_UNITS = 2.2;
export const SKETCH_END_STROKE_UNITS = 0.6;
export const SKETCH_TEXT_UNITS = 4.5;
export const SKETCH_MARK_TEXT_UNITS = 4;
export const SKETCH_MARK_TEXT_DROP_UNITS = 1.4;
export const SKETCH_NORTH_LEFT_UNITS = 2;
export const SKETCH_NORTH_TOP_UNITS = 6;
export const SKETCH_GROUND_OPACITY = 0.3;

const LIGHT = { bands: ["#7dd3fc", "#3b82f6", "#3730a3"], highlight: "#f59e0b" } as const;
const DARK = { bands: ["#7dd3fc", "#3b82f6", "#818cf8"], highlight: "#fcd34d" } as const;

/** The sketch's route colours by height band (highest first) and its highlighted line, per theme; its start, end and numbered marks are the website's. */
export const SKETCH_COLORS = {
  light: LIGHT,
  dark: DARK,
  start: "#16a34a",
  end: "#dc2626",
  markFill: "#ffffff",
  markStroke: "#2563eb",
  markText: "#0f172a",
  markRing: "#ffffff",
} as const;
