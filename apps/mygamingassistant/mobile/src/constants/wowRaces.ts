import { RETRY_MESSAGES } from "./retry";
/** The phone's own words for the race pages; those the website says too are in the shared copy. */
export const RACE_MESSAGES = {
  seeAllRaces: "See all races",
  ...RETRY_MESSAGES,
  loadingRace: "Loading the race",
  /** A race row, read out: its classes come first, since the row draws them as pictures. */
  rowClasses: (names: string) => `Classes: ${names}`,
} as const;

/** The "Only changed" chip's value, among the statuses': none of them may be named this ("changed" is one). */
export const RACE_ONLY_CHANGED_VALUE = "only-changed";

export const RACE_FILTER_KIND = { status: "status", changed: "changed", classId: "class" } as const;
export const RACE_ROW_CLASS_ICON_SIZE = 24;
export const RACIAL_ICON_SIZE = 32;
export const REMOVED_CHEVRON_SIZE = 20;
/** Rows each faction of the list skeleton draws. */
export const RACES_SKELETON_ROWS = 4;
/** What the skeleton of one race draws. */
export const RACE_SKELETON_CLASS_CHIPS = 4;
export const RACE_SKELETON_RACIALS = 4;
