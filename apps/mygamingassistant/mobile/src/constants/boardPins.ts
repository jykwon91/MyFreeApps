/** The pin button on a lineup, and the warning when a pin can't be kept. The website's own words. */
export const PIN_MESSAGES = {
  pin: "Pin lineup",
  unpin: "Unpin lineup",
  unwritable: "Pins and loadout won't persist (storage unavailable)",
  dismiss: "Dismiss",
} as const;

/** Pin all on a package: what the button says, and why it can't pin yet. */
export const PIN_ALL_MESSAGES = {
  label: "Pin all",
  loadingText: "Pinning…",
  failed: "This package's map isn't available, so its lineups can't be pinned",
  pinnedOne: "Pinned 1 lineup.",
  pinnedMany: (count: number) => `Pinned ${count} lineups.`,
  pinFailed: "Failed to pin lineups.",
  openRoundMode: "Round mode",
} as const;

/** The loadout: the utility carried this round, narrowing the board with the utility chips. */
export const LOADOUT_MESSAGES = {
  label: "My loadout",
  hint: "Select utilities you have this round to narrow the filter.",
  chip: (name: string) => `My loadout: ${name}`,
  noneMatchHeading: "Nothing in your loadout matches",
  noneMatchBody: "None of the utilities picked is in your loadout. Change one of them, or clear the loadout.",
  clearLoadout: "Clear loadout",
} as const;

/** Round mode: only the pinned lineups of this map and side, large. */
export const ROUND_MODE_MESSAGES = {
  enter: "Round mode",
  enterLabel: (count: number) => `Round mode, ${count} pinned`,
  exit: "Exit round mode",
  noPinsHeading: "No pins yet.",
  noPinsBody: "Pin lineups on the board to see them here.",
  noneMatchHeading: (count: number) => `None of your ${count} ${count === 1 ? "pin matches" : "pins match"} the filters`,
  noneMatchBody: "The side, utility or loadout hides them. Clear the filters to see them again.",
  backToLineups: "Back to the lineups",
  loading: "Loading pinned lineups",
  statusLabel: (game: string, map: string, side: string) => `${game} · ${map} · ${side}`,
} as const;
