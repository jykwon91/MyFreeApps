/** Zone-name prefixes that sort first on the lineup boards, in display order. Same as the website's. */
export const ZONE_ORDER_PREFIXES: readonly string[] = ["a site", "a-site", "a_site", "b site", "b-site", "b_site", "mid"];

/** Within-zone side ordering: the first side, the second, then both. */
export const SIDE_ORDER: Readonly<Record<string, number>> = { side_a: 0, side_b: 1, any: 2 };

/** Where a utility sorts within a zone, and the short name its filter chip carries. Same as the website's. */
export const UTILITY_DISPLAY: Readonly<Record<string, { label: string; sortOrder: number }>> = {
  smoke: { label: "Smoke", sortOrder: 0 },
  flash: { label: "Flash", sortOrder: 1 },
  molotov: { label: "Molotov", sortOrder: 2 },
  grenade: { label: "HE", sortOrder: 3 },
  recon: { label: "Recon", sortOrder: 5 },
  shock: { label: "Shock", sortOrder: 6 },
};

/** Utilities that aren't in the table above sort after the ones that are. */
export const UNKNOWN_UTILITY_SORT_ORDER = 99;

/** Valorant's roles in the order the website's agent picker lists them; any other role comes last. */
export const AGENT_ROLE_ORDER: readonly string[] = ["Duelist", "Initiator", "Controller", "Sentinel"];

export const VALORANT_SLUG = "valorant";
export const DEFAULT_SIDE_A_LABEL = "T";
export const DEFAULT_SIDE_B_LABEL = "CT";
export const BOTH_SIDES_LABEL = "Both";
export const UNKNOWN_ZONE_NAME = "Unknown Zone";
export const UNKNOWN_ZONE_SLUG = "unknown";

/** Trails a row that leaves the app for the website. */
export const EXTERNAL_LINK_GLYPH = "↗";

export const LINEUP_TAGLINE = "Utility lineups by map";

export const GAMES_MESSAGES = {
  loading: "Loading games",
  loadFailed: "Couldn't load the games.",
  checkConnection: "Check your connection and try again.",
  retry: "Try again",
  retrying: "Trying again...",
  emptyHeading: "No games yet",
  emptyBody: "There are no games to show right now.",
  opensWebsite: "Opens your browser",
} as const;

export const MAPS_MESSAGES = {
  screenTitle: "Maps",
  backTitle: "Games",
  loading: "Loading maps",
  loadFailed: "Couldn't load the maps.",
  emptyHeading: "No maps yet",
  emptyBody: "No maps available for this game.",
  imageFailed: "Map picture didn't load",
} as const;

export const MAP_BOARD_MESSAGES = {
  backTitle: "Maps",
  loading: "Loading lineups",
  loadFailed: "Couldn't load this map.",
  lineupsFailed: "Couldn't load the lineups.",
  retry: "Try again",
  retrying: "Trying again...",
  minimapFailed: "Map picture didn't load",
  sideFilter: "Side",
  agentFilter: "Agent",
  utilityFilter: "Utility",
  zoneFilter: "Area",
  clearFilters: "Clear filters",
  opensLineup: "Opens the lineup on the website",
  pictureFailed: "Picture didn't load",
  noPicture: "No picture",
} as const;
