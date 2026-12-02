import type { LineupPackage } from "@mygamingassistant/api-client/types/game";

export const PACKAGES_MESSAGES = {
  loading: "Loading packages",
  loadFailed: "Couldn't load the packages.",
  checkConnection: "Check your connection and try again.",
  retry: "Try again",
  retrying: "Trying again…",
  emptyHeading: "No packages yet",
  emptyBody: "There are no lineup packages to show right now.",
  emptyFilteredHeading: "No packages",
  emptyFilteredBody: "No packages match these filters.",
  clearFilters: "Clear filters",
  gameFilter: "Game",
  mapFilter: "Map",
  sideFilter: "Side",
  hint: "Named bundles of lineups. Tap one to see its lineups.",
  fallbackTitle: "Package",
  notFoundHeading: "We couldn't find that package",
  notFoundBody: "The link may be out of date, or the package may have been removed.",
  backToPackages: "Back to packages",
  detailLoading: "Loading package",
  detailLoadFailed: "Couldn't load this package.",
  noLineupsHeading: "No lineups",
  noLineupsBody: "This package has no lineups yet.",
  lineupLoading: "Loading lineup",
  lineupFailed: "Couldn't load this lineup.",
  lineupGone: "This lineup is no longer available.",
  lineupHint: "Tap a lineup to see how to throw it",
} as const;

/** How many stand-ins the loading screens draw. */
export const PACKAGE_SKELETON_CARDS = 3;
export const PACKAGE_LINEUP_SKELETON_ROWS = 3;

/** The side a package can be for, other than "any side" which is no filter. */
export const PACKAGE_SIDES: readonly LineupPackage["side"][] = ["side_a", "side_b", "any"];
