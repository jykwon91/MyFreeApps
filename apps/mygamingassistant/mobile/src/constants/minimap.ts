import { MIN_TOUCH_TARGET } from "@platform/mobile";

/** How far the full-screen minimap zooms in; and how much a double tap does. */
export const MINIMAP_MAX_SCALE = 4;
export const MINIMAP_DOUBLE_TAP_FACTOR = 2;
/** Each zoom button press zooms by this much. */
export const MINIMAP_BUTTON_ZOOM_FACTOR = 1.5;

/** Zones and pins are drawn in a square of this many units, however big the picture is. */
export const MINIMAP_VIEW_BOX = 1000;

/** The minimap's gestures' ids, for a test to drive them. */
export const MINIMAP_GESTURE_IDS = {
  pan: "minimap-pan",
  pinch: "minimap-pinch",
  tap: "minimap-tap",
  doubleTap: "minimap-double-tap",
  longPress: "minimap-long-press",
} as const;

export const MINIMAP_TEST_IDS = {
  image: "minimap-viewer-image",
  canvas: "minimap-canvas",
  clusterList: "minimap-cluster-list",
  zoneList: "minimap-zone-list",
  gestures: "minimap-gestures",
} as const;

/** Pins' colours, as the website's: stand blue, target orange, a badge of both grey. */
export const MINIMAP_COLORS = {
  stand: "#3b82f6",
  target: "#f97316",
  mixed: "#71717a",
  highlight: "#fde047",
  pinStroke: "#ffffff",
  clusterCount: "#ffffff",
  zoneHasLineups: "rgba(34,197,94,0.18)",
  zoneEmpty: "rgba(156,163,175,0.10)",
  zoneStrokeHasLineups: "rgba(34,197,94,0.7)",
  zoneStrokeEmpty: "rgba(255,255,255,0.25)",
  zoneActive: "rgba(59,130,246,0.32)",
  zoneStrokeActive: "rgba(59,130,246,0.95)",
} as const;

/** Sizes in points on the screen, whatever the zoom. */
export const MINIMAP_PIN = {
  /** A pin or badge this close to a tap is what was tapped. */
  hitRadius: MIN_TOUCH_TARGET / 2,
  /** Pins closer than this on the screen are one badge, so each is its own touch target. */
  clusterSpacing: MIN_TOUCH_TARGET,
  pinRadius: 9,
  clusterRadius: 14,
  highlightRadius: 17,
  guessRingRadius: 14,
  strokeWidth: 2,
  highlightStrokeWidth: 4,
  guessDash: 4,
  clusterCountSize: 13,
  /** How far below a badge's middle its count's baseline sits, to centre the digits. */
  clusterCountDrop: 4,
  zoneStrokeWidth: 1,
  zoneActiveStrokeWidth: 2.5,
} as const;

export const MINIMAP_MESSAGES = {
  pinsGroup: "Lineup pins on minimap",
  pinsOff: "Off",
  pinsStand: "Stand",
  pinsTarget: "Target",
  pinsBoth: "Both",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fit: "Show the whole map",
  canvasHint: "Pinch to zoom, drag to move. The lineup list on the map's screen has every lineup.",
  zoneHint: "Tap an area to show only its lineups.",
  zoneActive: (name: string) => `Showing only ${name}. Tap it again to show every area.`,
  countsLoading: "Loading how many lineups each area has…",
  countsFailed: "Couldn't load how many lineups each area has.",
  clusterTitle: (count: number) => `${count} ${count === 1 ? "lineup" : "lineups"} at this spot`,
  clusterClose: "Close the list",
  zonesHeading: "Areas",
  pickedZone: (name: string) => `Showing only ${name}`,
  clearedZone: "Showing every area",
} as const;
