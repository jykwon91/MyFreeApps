/** The map is as tall as this share of the screen, so the filters above it and the list below stay in reach. */
export const MAP_HEIGHT_SHARE = 0.55;
/** A map of a single place, or of places very close together, never zooms in past about this many degrees (a few blocks). */
export const MAP_MIN_DELTA = 0.02;
/** Room round the outermost pins, as a share of the span between them. */
export const MAP_PADDING_SHARE = 1.4;
/** After "Center on me", the map shows about this many degrees across (a neighborhood). */
export const MAP_CENTER_DELTA = 0.02;

export const MAP_COPY = {
  viewLabel: "Show places as",
  viewList: "List",
  viewMap: "Map",
  loading: "Loading your places",
  loadingMore: "Loading more places…",
  loadFailed: "Couldn't load your places on the map.",
  retry: "Try again",
  retrying: "Trying again…",
  emptyHeading: "Nothing to show on the map",
  emptyBody: "Places you pick from a search or a nearby lookup show up here. A place you typed in has no position.",
  unmapped: (count: number) => `${count} ${count === 1 ? "place has" : "places have"} no position, so ${count === 1 ? "it isn't on the map. It's" : "they aren't on the map. They're"} in the list.`,
  legend: "Green: go back. Red: skip. Grey: not on a list. Tap a pin to open the place.",
  mapLabel: "Map of your saved places",
  centerOnMe: "Center on me",
  centering: "Finding you…",
  centerDenied: "Location is off for MyFoodLog. Turn it on in Settings to center the map on you.",
  centerUnavailable: "Couldn't find where you are. Try again.",
  attribution: "© OpenStreetMap contributors",
} as const;
