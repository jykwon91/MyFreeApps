import { WORLD_MAP_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/worldMap/mapMarks";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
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
  zoneLabel: "wow-map-zone-label",
  card: "wow-map-card",
  artFailed: "wow-map-art-failed",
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
  hitRadius: 22,
  /** Clusters are drawn at least this far apart, so each is its own 44-point target. */
  clusterSpacing: 44,
  /** The left edge the map leaves to the system's swipe back. */
  backSwipeEdge: 24,
  pinRadius: 7,
  selectedPinRadius: 11,
  selectedRingRadius: 17,
  clusterRadius: 13,
  youRadius: 7,
  youHaloRadius: 14,
  strokeWidth: 2.5,
  gridStrokeWidth: 1,
  /** The 10% coordinate grid drawn when the art fails. */
  gridStep: 10,
  /** A double tap zooms in this much about where it landed. */
  doubleTapFactor: 2,
  longPressMs: 500,
  /** Room the selected pin's card takes at the bottom. */
  labelOffset: 16,
  zoneLabelWidth: 150,
} as const;

/** One press of + or −: half a zoom level, as on the website. */
export const MAP_ZOOM_BUTTON_FACTOR = Math.SQRT2;

/** The pictures on the map's buttons. */
export const MAP_BUTTON_ICON_SIZE = 20;

/** Room the zoom buttons leave under them for the picked place's card. */
export const MAP_CARD_ROOM = 230;

export const MAP_ROW_ICON_SIZE = 32 satisfies GameIconSize;
export const MAP_CARD_ICON_SIZE = 40 satisfies GameIconSize;

/** How many rows each list section shows before "Show more", as on the website. */
export const MAP_PAGE_SIZES = { find: 8, quests: 5, instances: 4, search: 8 } as const;

/** What the loading outline draws: the rows of the open list. */
export const MAP_SKELETON = { rows: 4 } as const;

/** A change to the search results is read out once the typing stops for this long. */
export const MAP_ANNOUNCE_DELAY_MS = 600;

/** The phone's own words for the screen; those the website says too are in the shared copy. */
export const MAP_MESSAGES = {
  loading: "Loading the World Map",
  loadError: WORLD_MAP_COPY.loadError,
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
  searchNpcsFailed: "Some NPCs couldn't be loaded, so not every NPC can be found. Leave and come back to try again.",
  searchLoading: "Loading the NPCs",
  findLabel: "Find",
  questsFrom: (giver: string) => `Quests from ${giver}`,
  questLine: (level: number, title: string) => `Level ${level}: ${title}`,
  noZone: 'Say where you are — a town like "Goldshire" or your coordinates — to see what\'s nearest to you.',
  setWhere: "Set where you are",
  zoneCentre: (zone: string) => `Measuring from the middle of ${zone}.`,
  straightLine: "Distances are in a straight line, not the way there.",
  showMore: "Show more",
  showMoreLeft: (left: number) => `Show more (${left} left)`,
  coordinates: (x: string, y: string) => `${x}, ${y}`,
  coordinatesLabel: (x: string, y: string) => `Coordinates ${x}, ${y}`,
  backToList: "Back to list",
  clearSelection: (name: string) => `Clear selection: ${name}`,
  showOnMapLabel: (name: string) => `Show ${name} on the map`,
  mapLabel: (name: string, count: number) => `Map: ${name}, ${count === 1 ? "1 place" : `${count} places`}`,
  mapTitle: (name: string) => `Map: ${name}`,
  mapHint: "Pinch or double-tap to zoom, drag to move, tap a pin to pick it, hold to say you're there",
  showing: (name: string) => `Showing ${name}`,
  selected: (name: string, where: string) => `Selected ${name}, ${where}`,
  up: (name: string) => `Up to ${name}`,
  zones: "Zones on this map",
  zonesSheet: (name: string) => `Zones on ${name}`,
  layers: "Layers",
  layersTitle: (name: string) => `Layers on ${name}`,
  layersSearchNote: "Layers are hidden while a search's results are on the map.",
  layersDefaults: "Back to the default layers",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fit: "Fit",
  fitLabel: "Show the whole map",
  openZone: "Open a zone",
  artFailed: "The map picture didn't load — showing the coordinate grid.",
  pressTitle: (x: string, y: string) => `This spot (${x}, ${y})`,
  imHere: (x: string, y: string) => `I'm here (${x}, ${y})`,
  copyCoordinates: "Copy coordinates",
  copied: "Coordinates copied",
  copyFailed: "Couldn't copy the coordinates",
  noNpcData: "No NPC data for this Forever zone yet.",
  youLabel: "You",
  clusterLabel: (count: number) => `${count} places here`,
} as const;
