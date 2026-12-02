/** What the tab screen is called to a pushed screen's back button (iOS), so its route name never shows. */
export const ROOT_TAB_TITLE = "Games";

/** Trails a row that leaves the app for the website. */
export const EXTERNAL_LINK_GLYPH = "↗";

/** Trails a row that opens another screen of the app. */
export const IN_APP_LINK_GLYPH = "›";

/** Trails an active-filter chip: tapping it removes the filter. */
export const REMOVE_GLYPH = "×";

export const LINEUP_TAGLINE = "Utility lineups by map";

export const GAMES_MESSAGES = {
  loading: "Loading games",
  loadFailed: "Couldn't load the games.",
  checkConnection: "Check your connection and try again.",
  retry: "Try again",
  retrying: "Trying again…",
  emptyHeading: "No games yet",
  emptyBody: "There are no games to show right now.",
  opensWebsiteCaption: "Opens the website",
} as const;

export const MAPS_MESSAGES = {
  fallbackTitle: "Maps",
  loading: "Loading maps",
  loadFailed: "Couldn't load the maps.",
  emptyHeading: "No maps yet",
  emptyBody: "No maps available for this game.",
  imageFailed: "Map picture didn't load",
  notFoundHeading: "We couldn't find that game",
  notFoundBody: "The link may be out of date, or the game may have moved.",
  backToGames: "Back to games",
} as const;

export const MAP_BOARD_MESSAGES = {
  fallbackTitle: "Map",
  loading: "Loading lineups",
  loadFailed: "Couldn't load this map.",
  noLineupsHeading: "No lineups",
  lineupsFailed: "Couldn't load the lineups.",
  retry: "Try again",
  retrying: "Trying again…",
  minimapFailed: "Map picture didn't load",
  sideFilter: "Side",
  agentFilter: "Agent",
  utilityFilter: "Utility",
  zoneFilter: "Area",
  agentHint: "Pick an agent to filter by ability",
  clearFilters: "Clear filters",
  pictureFailed: "Picture didn't load",
  lineupHint: `Tap a lineup to watch it on the website ${EXTERNAL_LINK_GLYPH}`,
  filters: "Filters",
  clear: "Clear",
  done: "Done",
  showMap: "Show the map full screen",
  closeMap: "Close the map",
  removeFilter: "Remove filter",
  notFoundHeading: "We couldn't find that map",
  notFoundBody: "The link may be out of date, or the map may have moved.",
  backToMaps: "Back to maps",
} as const;

export const LINEUP_MESSAGES = {
  notFoundHeading: "We couldn't find that lineup",
  notFoundBody: "The link may be out of date.",
  backToGames: "Back to games",
} as const;
