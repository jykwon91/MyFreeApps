import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { INPUT_MODE, INPUT_MODES } from "@mygamingassistant/api-client/wow/data/itemInputModes";
import { RETRY_MESSAGES } from "./retry";

export const COMPARE_PAGE_PATH = "/wow-forever/compare" satisfies GameFeature["path"];
export const COMPARE_TITLE = COMPARE_COPY.title;

/** The ways to add an item on the phone: reading a screenshot needs a photo picker the app doesn't carry yet. */
export const COMPARE_INPUT_MODES = INPUT_MODES.filter((mode) => mode.id !== INPUT_MODE.SCREENSHOT);

/** The phone's own words for Item Compare; those the website says too are in the shared copy. */
export const COMPARE_MESSAGES = {
  ...RETRY_MESSAGES,
  searchSheetTitle: (itemLabel: string) => `Find ${itemLabel}`,
  searchClose: "Done",
  pasteInstead: "Paste its text instead",
  listLoading: "Loading the item list",
  detailsTitle: "Details",
  detailsActionLabel: (itemLabel: string) => `Details of ${itemLabel}, slot, armor and stats`,
  detailsSummary: (slot: string, statCount: number, editedCount: number) => {
    const stats = statCount === 1 ? "1 stat" : `${statCount} stats`;
    return [slot, stats, editedCount > 0 ? `${editedCount} edited` : ""].filter(Boolean).join(" · ");
  },
  best: "Best",
  showResult: "Show result",
  resultBarEmpty: COMPARE_COPY.resultEmpty,
  pickedFor: (itemLabel: string, name: string) => `${name} chosen for ${itemLabel}`,
  readNotice: (itemLabel: string) => `Read ${itemLabel} from pasted text`,
} as const;

export const COMPARE_TEST_IDS = {
  screen: "wow-compare",
  settings: "compare-settings",
  disclaimer: "compare-disclaimer",
  card: "compare-card",
  name: "compare-name",
  sourceNote: "compare-source-note",
  resetToGameFiles: "compare-reset",
  searchButton: "compare-search-button",
  picked: "compare-picked",
  sheet: "compare-search-sheet",
  searchRow: "compare-search-row",
  searchSkeleton: "compare-search-skeleton",
  searchSkeletonRow: "compare-search-skeleton-row",
  details: "compare-details",
  detailsSummary: "compare-details-summary",
  statRow: "compare-stat-row",
  edited: "compare-edited",
  notices: "compare-notices",
  result: "compare-result",
  rankedRow: "compare-ranked-row",
  breakdown: "compare-breakdown",
  breakdownLine: "compare-breakdown-line",
  resultBar: "compare-result-bar",
  clientData: "compare-client-data",
} as const;

export const COMPARE_ICON_SIZE = 32 satisfies GameIconSize;
export const COMPARE_ROW_ICON_SIZE = 24 satisfies GameIconSize;
export const COMPARE_REMOVE_GLYPH_SIZE = 20;
export const COMPARE_CHEVRON_SIZE = 20;
export const COMPARE_HEADLINE_ICON_SIZE = 24;
/** How long a result must stay put before it is read out: longer than the pause between two digits. */
export const COMPARE_ANNOUNCE_DELAY_MS = 800;
/** What a field of the details takes. */
export const COMPARE_LIMITS = {
  armor: { min: 0, max: 99_999 },
  damage: { min: 0, max: 99_999, decimals: 1 },
  speed: { min: 0, max: 99, decimals: 2 },
  statAmount: { min: -9_999, max: 9_999, decimals: 1 },
  hitPct: { min: 0, decimals: 1 },
} as const;
