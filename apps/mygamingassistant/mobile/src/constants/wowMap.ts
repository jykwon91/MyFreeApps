import { WORLD_MAP_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/worldMap/mapMarks";
import { MAP_ZOOM_STEP } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { MIN_TOUCH_TARGET } from "@platform/mobile";
import type { MapTab } from "../types/MapTab";
import { RETRY_MESSAGES } from "./retry";

export const MAP_PAGE_PATH = WORLD_MAP_PAGE_PATH;
export const MAP_TITLE = WORLD_MAP_COPY.title;

/** `?view=` — which of the two tabs is open. */
export const MAP_VIEW_PARAM = "view";
/** `?poi=` — the place picked, shown on the map with its card. */
export const MAP_POI_PARAM = "poi";

export const MAP_VIEW = { map: "map", list: "list" } as const;

export const MAP_TEST_IDS = {
  screen: "wow-map",
  skeleton: "wow-map-skeleton",
  skeletonRow: "wow-map-skeleton-row",
  skeletonMap: "wow-map-skeleton-map",
  where: "wow-map-where",
  whereSheet: "wow-map-where-sheet",
  search: "wow-map-search",
  searchResults: "wow-map-search-results",
  list: "wow-map-list",
  row: "wow-map-row",
  canvas: "wow-map-canvas",
  art: "wow-map-art",
  gestures: "wow-map-gestures",
  marker: "wow-map-marker",
  cluster: "wow-map-cluster",
  you: "wow-map-you",
  destination: "wow-map-destination",
  routeLeg: "wow-map-route-leg",
  routeStop: "wow-map-route-stop",
  routeStart: "wow-map-route-start",
  routeEnd: "wow-map-route-end",
  zoomButtons: "wow-map-zoom-buttons",
  chrome: "wow-map-chrome",
  tabs: "wow-map-tabs",
  mapTab: "wow-map-tab",
  mapHeader: "wow-map-header",
  mapHeaderRow: "wow-map-header-row",
  cardHeading: "wow-map-card-heading",
  mapArea: "wow-map-area",
  cardScroll: "wow-map-card-scroll",
  zoneLabel: "wow-map-zone-label",
  card: "wow-map-card",
  artFailed: "wow-map-art-failed",
  artLoading: "wow-map-art-loading",
  pressSheet: "wow-map-press-sheet",
  layersSheet: "wow-map-layers-sheet",
} as const;

/** The gestures' ids, for a test to drive them. */
export const MAP_GESTURE_IDS = {
  pan: "wow-map-pan",
  pinch: "wow-map-pinch",
  tap: "wow-map-tap",
  doubleTap: "wow-map-double-tap",
  longPress: "wow-map-long-press",
} as const;

/** The canvas, in points on the screen. */
export const MAP_CANVAS = {
  /** A pin or cluster this close to a tap is what was tapped. */
  hitRadius: MIN_TOUCH_TARGET / 2,
  /** Clusters are drawn at least this far apart, so each is its own touch target. */
  clusterSpacing: MIN_TOUCH_TARGET,
  /** The left edge the map leaves to the system's swipe back. */
  backSwipeEdge: 24,
  /** How far inside the visible part a zoomed picture's top or bottom edge may come: room for a pin's ring and name. */
  edgeRoom: 36,
  pinRadius: 7,
  selectedPinRadius: 11,
  selectedRingRadius: 17,
  clusterRadius: 13,
  youRadius: 7,
  youHaloRadius: 14,
  strokeWidth: 2.5,
  /** The picked pin's ring is drawn this much thicker than other outlines. */
  selectedStrokeFactor: 1.5,
  selectedRingOpacity: 0.25,
  clusterCountSize: 12,
  /** How far below a cluster's middle its count's baseline sits, to centre the digits. */
  clusterCountDrop: 4,
  /** The count's outline is thinner than a pin's, so small digits stay open. */
  clusterCountOutlineFactor: 0.5,
  /** The picked place's (or a link's spot's) name, and its gap above the ring. */
  pinNameSize: 13,
  pinNameGap: 4,
  zoneNameSize: 12,
  /** Names on the map grow with the phone's text size up to this many times (cluster counts stay in their circles). */
  maxTextScale: 2,
  /** The picked place's card covers at most this share of the map's height; past it, the card scrolls. */
  cardMaxShare: 0.5,
  /** The zoom buttons in their column at the map's bottom right: in, out and fit. */
  zoomButtonCount: 3,
  zoneDetailSize: 11,
  /** The zone's level range sits this far under its name. */
  zoneDetailDrop: 13,
  gridStrokeWidth: 1,
  /** The 10% coordinate grid drawn when the art fails. */
  gridStep: 10,
  /** A double tap zooms in this much about where it landed. */
  doubleTapFactor: 2,
  longPressMs: 500,
} as const;

/** One press of + or −: the website's zoom step (half a zoom level, about 1.4×). */
export const MAP_ZOOM_BUTTON_FACTOR = 2 ** MAP_ZOOM_STEP;

/** The pictures on the map's buttons. */
export const MAP_BUTTON_ICON_SIZE = 20;

export const MAP_ROW_ICON_SIZE = 32 satisfies GameIconSize;
export const MAP_CARD_ICON_SIZE = 40 satisfies GameIconSize;

/** What the loading outline draws: the rows of the open list. */
export const MAP_SKELETON = { rows: 4 } as const;

/** How many layouts of the list a scroll restore waits through for the rows to be tall enough before it scrolls as far as it can. */
export const MAP_SCROLL_RESTORE_TRIES = 4;
/** How often the list's scroll position is noted, to put it back after the directions cover it. */
export const MAP_SCROLL_THROTTLE_MS = 100;

/** A change to the search results is read out once the typing stops for this long. */
export const MAP_ANNOUNCE_DELAY_MS = 600;

const MAP_MESSAGES_DIRECTIONS_AFTER = "directions";

/** The phone's own words for the screen; those the website says too are in the shared copy. */
export const MAP_MESSAGES = {
  loading: "Loading the World Map",
  artLoading: "Loading the map picture",
  searching: "Searching…",
  retry: RETRY_MESSAGES.retry,
  retrying: RETRY_MESSAGES.retrying,
  tabsLabel: "Show",
  tabMap: "Map",
  tabList: "List",
  whereLabel: "Where you are",
  level: (level: number) => `level ${level}`,
  whereHint: "Change where you are, your faction, class and level",
  whereUnset: "Say where you are",
  whereSheetTitle: "Where are you?",
  whereField: "Where are you?",
  wherePlaceholder: '"Goldshire" or "Old Town 78.4, 53.2"',
  whereSet: "Set",
  whereWhich: "Which one?",
  whereDidYouMean: (name: string) => `Did you mean ${name}?`,
  positionAt: (zone: string, x: string, y: string) => `You're at ${x}, ${y} on the ${zone} map.`,
  positionSaved: (where: string) => `Position saved. ${where}`,
  searchLabel: "Find an NPC or place",
  searchPlaceholder: '"Ryback", "Goldshire" or "warlock trainer"',
  searchNpcs: "NPCs",
  searchPlaces: "Places",
  searchShowAll: (count: number) => `Show all ${count} on the map`,
  searchNothing: "No NPCs or places match. Check the spelling or try fewer words.",
  searchCount: (count: number) => (count === 1 ? "1 result" : `${count} results`),
  searchNpcsFailed: "Some NPCs couldn't be loaded, so not every NPC can be found.",
  searchLoading: "Loading the NPCs",
  findLabel: "Find",
  questsFrom: (giver: string) => `Quests from ${giver}`,
  questLine: (level: number, title: string) => `Level ${level}: ${title}`,
  noZone: 'Say where you are — a town like "Goldshire" or your coordinates — to see what\'s nearest to you.',
  setWhere: "Set where you are",
  zoneCentre: (zone: string) => `Measuring from the middle of ${zone}.`,
  straightLine: "Distances are in a straight line, not the way there.",
  showMoreLeft: (left: number) => `Show more (${left} left)`,
  coordinates: (x: string, y: string) => `${x}, ${y}`,
  coordinatesLabel: (x: string, y: string) => `Coordinates ${x}, ${y}`,
  backToList: "Back to list",
  clearSelection: (name: string) => `Clear selection: ${name}`,
  /** What a link to a spot says: the website's "Directions", which opens the map with the way there. */
  directions: "Directions",
  /** Starts with what the button or link says, so voice control can name it. */
  showOnMapLabel: (name: string, label: string = WORLD_MAP_COPY.showOnMap) => `${label}: ${name}`,
  /** What a link whose text is the place itself does, said after it: "Westfall (42.1, 65.9), directions". */
  directionsAfter: MAP_MESSAGES_DIRECTIONS_AFTER,
  placeDirectionsLabel: (place: string) => `${place}, ${MAP_MESSAGES_DIRECTIONS_AFTER}`,
  mapLabel: (name: string, count: number) => `Map: ${name}, ${count === 1 ? "1 place" : `${count} places`}`,
  mapTitle: (name: string) => `Map: ${name}`,
  mapHint: "Pinch or double-tap to zoom, drag to move, tap a pin to pick it, hold to say you're there",
  showing: (name: string) => `Showing ${name}`,
  up: (name: string) => `Up to ${name}`,
  zones: "Zones on this map",
  zonesSheet: (name: string) => `Zones on ${name}`,
  layers: "Layers",
  layersTitle: (name: string) => `Layers on ${name}`,
  layersSearchNote: "Layers are hidden while a search's results are on the map.",
  layersDefaults: "Back to the default layers",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fitLabel: "Show the whole map",
  openZone: "Open a zone",
  artFailed: "The map picture didn't load — showing the coordinate grid.",
  pressTitle: (x: string, y: string) => `This spot (${x}, ${y})`,
  imHere: (x: string, y: string) => `I'm here (${x}, ${y})`,
  copyCoordinates: "Copy coordinates",
  copied: "Coordinates copied",
  copyFailed: "Couldn't copy the coordinates",
  clusterLabel: (count: number) => `${count} places here`,
  findingNpc: "Finding the NPC from the link…",
  npcLinkFailed: "The NPC list didn't load, so the link's NPC can't be found yet.",
} as const;

/** The Map | List control. */
export const MAP_TAB_SEGMENTS: readonly { value: MapTab; label: string }[] = [
  { value: MAP_VIEW.map, label: MAP_MESSAGES.tabMap },
  { value: MAP_VIEW.list, label: MAP_MESSAGES.tabList },
];
