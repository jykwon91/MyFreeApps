import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { ITEMS_LIST_WINDOW } from "./wowItems";
import { RETRY_MESSAGES } from "./retry";

export const CHANGES_TEST_ID = "wow-changes";
/** The screen's pieces, which its loading outline draws under the same names. */
export const CHANGES_TEST_IDS = {
  categories: "wow-changes-categories",
  search: "wow-changes-search",
  filterBar: "wow-changes-filter-bar",
  count: "wow-changes-count",
  card: "wow-changes-card",
  row: "wow-changes-row",
} as const;
export const CHANGE_FILTERS_TEST_ID = "wow-changes-filters";
export const CHANGE_ICON_SIZE = 32;
/** The count is read out once the typing has stopped for this long. */
export const CHANGE_COUNT_ANNOUNCE_DELAY_MS = 800;
/** Cards a loading outline draws: the same as the website's. */
export { CHANGE_SKELETON_ROWS as CHANGE_SKELETON_CARDS } from "@mygamingassistant/api-client/wow/data/changes/changeFeedConfig";
/** Lines of a name before it is cut short. */
export const CHANGE_NAME_LINES = 3;
/**
 * The list's windowing: the Items category has thousands of cards in one FlatList, so it keeps the Items list's short window of
 * mounted rows rather than the default's 21 screens of them.
 */
export const CHANGES_LIST_WINDOW = ITEMS_LIST_WINDOW;

export const CHANGE_FILTER_KIND = { classId: "classId", since: "since" } as const;

/** The phone's own words for the Changes screen; those the website says too are in the shared copy. */
export const CHANGE_MESSAGES = {
  ...RETRY_MESSAGES,
  loading: "Loading changes",
  sinceChip: "Since last build",
  clearSearch: "Clear search",
  clearFilters: "Clear filters",
  clearSearchAndFilters: "Clear search and filters",
  notThere: CHANGES_COPY.notThereSpoken,
  /** "Classic: not there". */
  sideLabel: (side: string, value: string) => `${side}: ${value}`,
} as const;
