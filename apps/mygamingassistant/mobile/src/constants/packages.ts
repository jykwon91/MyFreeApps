import { RETRY_MESSAGES } from "./retry";
import type { LineupPackage } from "@mygamingassistant/api-client/types/game";

export const PACKAGES_MESSAGES = {
  loading: "Loading packages",
  loadFailed: "Couldn't load the packages.",
  checkConnection: "Check your connection and try again.",
  ...RETRY_MESSAGES,
  emptyHeading: "No packages yet",
  emptyBody: "There are no lineup packages to show right now.",
  emptyFilteredHeading: "No matching packages",
  emptyFilteredBody: "Try another map or side, or clear the filters.",
  clearFilters: "Clear filters",
  allGames: "All games",
  gameFilter: "Game",
  mapFilter: "Map",
  sideFilter: "Side",
  loadingGames: "Loading games…",
  gamesFailed: "Couldn't load games. Pull down to try again.",
  loadingMaps: "Loading maps…",
  mapsFailed: "Couldn't load maps. Pull down to try again.",
  hint: "Named bundles of lineups. Tap one to see its lineups.",
  fallbackTitle: "Package",
  notFoundHeading: "We couldn't find that package",
  notFoundBody: "The link may be out of date, or the package may have been removed.",
  backToPackages: "Back to packages",
  detailLoading: "Loading package",
  detailLoadFailed: "Couldn't load this package.",
  lineupsLoadFailed: "Couldn't load this package's lineups.",
  noLineupsHeading: "No lineups",
  noLineupsBody: "This package has no lineups yet.",
  lineupLoading: "Loading lineup",
  lineupFailed: "Couldn't load this lineup.",
  lineupGone: "This lineup is no longer available.",
} as const;

/** How many stand-ins the loading screens draw. */
export const PACKAGE_SKELETON_CARDS = 3;
export const PACKAGE_LINEUP_SKELETON_ROWS = 3;

/** The sides a package can be for, in the order the side filter lists them. Exactly one of these, or none picked for any package. */
export const PACKAGE_SIDES: readonly LineupPackage["side"][] = ["side_a", "side_b", "any"];

/** The address params that carry the package filters. */
export const PACKAGE_PARAM = { game: "game", map: "map", side: "side" } as const;
