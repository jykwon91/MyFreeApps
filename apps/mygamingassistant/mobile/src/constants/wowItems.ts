import { ITEM_SORT } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemSortKey";
import { SORT_DIRECTION } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemSortDirection";
import type { ItemSortChoice } from "../types/ItemSortChoice";
import { RETRY_MESSAGES } from "./retry";

export const ITEMS_TEST_ID = "wow-items";
export const ITEM_TEST_ID = "wow-item";
/** The list's pieces, which its skeleton draws under the same names. */
export const ITEMS_TEST_IDS = {
  search: "wow-items-search",
  filterBar: "wow-items-filter-bar",
  count: "wow-items-count",
  row: "wow-items-row",
} as const;
/** The item page's pieces, which its skeleton draws under the same names. */
export const ITEM_TEST_IDS = {
  header: "wow-item-header",
  tooltip: "wow-item-tooltip",
  howToGet: "wow-item-how-to-get",
  noSources: "wow-item-no-sources",
  notFound: "wow-item-not-found",
  other: "wow-item-other",
} as const;
/** The item details sheet's pieces. */
export const ITEM_SHEET_TEST_IDS = {
  sheet: "wow-item-sheet",
  skeleton: "wow-item-sheet-skeleton",
  recipe: "wow-item-sheet-recipe",
  missing: "wow-item-sheet-missing",
  link: "wow-item-name-link",
} as const;
/** Lines the details sheet's tooltip skeleton draws under its name. */
export const ITEM_SHEET_SKELETON_LINES = 6;

export const ITEM_ROW_ICON_SIZE = 32;
export const ITEM_PAGE_ICON_SIZE = 48;
/** Lines of an item's name in a row before it is cut short. */
export const ITEM_ROW_NAME_LINES = 2;
/** The item count is read out once the typing has stopped for this long. */
export const ITEM_COUNT_ANNOUNCE_DELAY_MS = 800;
/** Lines the item page's tooltip skeleton draws. */
export const ITEM_TOOLTIP_SKELETON_LINES = 8;
export const ITEM_SOURCE_SKELETON_BLOCKS = 2;

/**
 * The Items list's windowing: ten thousand rows in one FlatList, so a short window of mounted rows (the default keeps 21 screens
 * of them) keeps memory flat while scrolling. Release build, Android emulator, 200 swipes: peak 391 MB with the default, 245 MB with this.
 */
export const ITEMS_LIST_WINDOW = { initialNumToRender: 12, maxToRenderPerBatch: 8, windowSize: 5 } as const;

export const ITEM_LEVEL_FIELDS_TEST_ID = "wow-items-level-fields";
/** Where the About row will be, in the list's and the item page's skeletons. */
export const ITEM_SKELETON_ABOUT_TEST_ID = "wow-item-skeleton-about";

/** The system text scale from which the two level boxes stack: side by side, each label ("Required level from") would not fit its half. */
export const LEVEL_FIELDS_STACK_FONT_SCALE = 1.3;

/** Mobs and instance drops shown before "Show all". */
export const SOURCE_ROWS_SHOWN = 5;

export const ITEM_FILTER_KIND = {
  quality: "quality",
  group: "group",
  slot: "slot",
  type: "type",
  change: "change",
  requiredMin: "requiredMin",
  requiredMax: "requiredMax",
  itemLevelMin: "itemLevelMin",
  itemLevelMax: "itemLevelMax",
} as const;

/** Every order the Sort sheet offers. */
export const ITEM_SORT_CHOICES: readonly ItemSortChoice[] = [
  { sort: ITEM_SORT.itemLevel, direction: SORT_DIRECTION.desc, label: "Item level, highest first" },
  { sort: ITEM_SORT.itemLevel, direction: SORT_DIRECTION.asc, label: "Item level, lowest first" },
  { sort: ITEM_SORT.requiredLevel, direction: SORT_DIRECTION.desc, label: "Required level, highest first" },
  { sort: ITEM_SORT.requiredLevel, direction: SORT_DIRECTION.asc, label: "Required level, lowest first" },
  { sort: ITEM_SORT.name, direction: SORT_DIRECTION.asc, label: "Name, A to Z" },
  { sort: ITEM_SORT.name, direction: SORT_DIRECTION.desc, label: "Name, Z to A" },
];

/** The phone's own words for the item pages; those the website says too are in the shared copy. */
export const ITEM_MESSAGES = {
  ...RETRY_MESSAGES,
  loadingList: "Loading items",
  loadingItem: "Loading the item",
  itemTitle: "Item",
  seeHowToGet: "See how to get it",
  nameHint: "Shows its stats",
  sheetClose: "Close",
  loadingStats: "Loading the item's stats",
  statsLoadError: "Couldn't load this item's stats.",
  recipeLabel: "Recipe item",
  sort: "Sort",
  sortSheetTitle: "Sort by",
  searchAction: (name: string) => (name ? `Search Items for “${name}”` : "Search Items"),
  clearSearch: "Clear search",
  clearFilters: "Clear filters",
  clearSearchAndFilters: "Clear search and filters",
} as const;
