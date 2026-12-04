import { RETRY_MESSAGES } from "./retry";
/** The phone's own words for the class pages; those the website says too are in the shared copy. */
export const CLASS_MESSAGES = {
  changesFailed: (name: string) => `Couldn't load what changed for ${name}.`,
  noneChanged: (heading: string) => `No changed ${heading.toLowerCase()} found.`,
  showAll: (count: number) => `Show all ${count}`,
  showFewer: "Show fewer",
  loadingRaces: "Loading playable races",
  loadingChanges: "Loading what changed",
  ...RETRY_MESSAGES,
} as const;

export const CLASS_LIST_ICON_SIZE = 32;
export const CLASS_HEADER_ICON_SIZE = 48;
/** Changed talents or spells listed before "Show all". */
export const CLASS_CHANGES_PREVIEW = 5;
/** Rows each group of the changes skeleton draws. */
export const CLASS_CHANGES_SKELETON_ROWS = 4;
