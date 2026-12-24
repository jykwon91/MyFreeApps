import type { PickPrompts } from "@mygamingassistant/api-client/wow/types/pickPrompts";
import type { DirectionsView } from "../types/DirectionsView";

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
  tabs: "wow-map-directions-tabs",
  mapView: "wow-map-directions-map-view",
  summary: "wow-map-directions-summary",
  strip: "wow-map-directions-strip",
  stripPlanning: "wow-map-directions-strip-planning",
  prev: "wow-map-directions-prev",
  next: "wow-map-directions-next",
  wholeRoute: "wow-map-directions-whole-route",
  showStepOnMap: "wow-map-directions-show-step-on-map",
  pickBanner: "wow-map-directions-pick-banner",
} as const;

/** `?dv=` — which of Directions' two views is open; `?ds=` — the step picked (1-based). Both replace the address, never add to Back. */
export const DIRECTIONS_VIEW_PARAM = "dv";
export const DIRECTIONS_STEP_PARAM = "ds";
export const DIRECTIONS_VIEW = { steps: "steps", map: "map" } as const;

/** The phone's own words for directions; those the website says too are in the shared `DIRECTIONS_COPY`. */
export const DIRECTIONS_MESSAGES = {
  stepLabel: (number: number, total: number, text: string) => `Step ${number} of ${total}: ${text}`,
  locationSet: (title: string) => `Your location is now ${title}`,
  routeEnds: (from: string, to: string) => `From ${from}, to ${to}`,
  insideLineLabel: (number: number, text: string) => `${number}. ${text}`,
  tabSteps: "Steps",
  tabMap: "Map",
  tabsLabel: "Directions view",
  /** The Map view's one line of where the route goes; it takes you back to the steps. */
  summaryHint: "Shows the steps",
  prev: "Previous step",
  next: "Next step",
  wholeRoute: "Whole route",
  stepCount: (total: number) => (total === 1 ? "1 step" : `${total} steps`),
  stepOfTotal: (number: number, total: number) => `Step ${number} of ${total}`,
  showStepOnMapLabel: (number: number, showOnMap: string) => `${showOnMap}: step ${number}`,
  planning: "Finding the route",
  /** The map's name for a screen reader: the route, then the map being shown (with no start yet, just where it goes). */
  mapLabel: (from: string | null, to: string, mapName: string) => `${from === null ? `Route to ${to}` : `Route from ${from} to ${to}`}. ${mapName}`,
} as const;

/** "Choose on map" under each end's name: a phone is tapped, not clicked. */
export const DIRECTIONS_TAP_PROMPTS: PickPrompts = { start: "Tap where you're starting", destination: "Tap where you're going" };

/** What the banner over the map says while a spot is being chosen, per end: on a zone's map, and on a continent's or the world's (where a tap opens a zone and sets nothing). */
export const DIRECTIONS_PICK_BANNER = {
  zone: { start: "Tap the map to set your start.", destination: "Tap the map to set your destination." },
  wide: { start: "Open a zone first: tap one on this map, then tap to set your start.", destination: "Open a zone first: tap one on this map, then tap to set your destination." },
  cancel: "Cancel",
  cancelHint: "Stops choosing a spot on the map",
} as const;

/** What a screen reader hears once a spot is chosen, said once for each choice and never when the directions open. */
export const DIRECTIONS_PICK_SAID = {
  start: (title: string) => `Start set to ${title}`,
  destination: (title: string) => `Destination set to ${title}`,
} as const;

/** The most of the screen's height the heading and the From / To boxes take before they scroll (at the largest text sizes). */
export const DIRECTIONS_FIELDS_MAX_SHARE = 0.5;

/** The two views' segments. */
export const DIRECTIONS_TAB_SEGMENTS: readonly { value: DirectionsView; label: string }[] = [
  { value: DIRECTIONS_VIEW.steps, label: DIRECTIONS_MESSAGES.tabSteps },
  { value: DIRECTIONS_VIEW.map, label: DIRECTIONS_MESSAGES.tabMap },
];

/** The most of the screen's height the strip under Directions' map takes before it scrolls (at the largest text sizes). */
export const DIRECTIONS_STRIP_MAX_SHARE = 0.25;

/** The same for the heading and the route's one line above the map, so the map keeps its room (at least the zoom buttons' column). */
export const DIRECTIONS_MAP_HEADER_MAX_SHARE = 0.2;

/** The strip under the map keeps room for its small heading line and this many lines for the step's words (all scaled by the text size), so it does not change height as the steps are walked. */
export const DIRECTIONS_STRIP_TEXT_LINES = 2;
export const DIRECTIONS_STRIP_LINE_HEIGHT = 1.4;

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
