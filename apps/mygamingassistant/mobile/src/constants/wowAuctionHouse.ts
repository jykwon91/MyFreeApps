import { RETRY_MESSAGES } from "./retry";
import { ITEMS_LIST_WINDOW } from "./wowItems";

export const AUCTION_HOUSE_PATH = "/wow-forever/auction-house";
export const AUCTION_HOUSE_TITLE = "Auction house prices";

export const AUCTION_TEST_ID = "wow-auction-house";
/** The screen's pieces, which its loading outline draws under the same names. */
export const AUCTION_TEST_IDS = {
  houseSwitch: "wow-auction-house-switch",
  search: "wow-auction-house-search",
  filterBar: "wow-auction-house-filter-bar",
  count: "wow-auction-house-count",
  row: "wow-auction-house-row",
  priceBlock: "wow-auction-house-price-block",
  goldFields: "wow-auction-house-gold-fields",
  gearFor: "wow-auction-house-gear-for",
  levelFields: "wow-auction-house-level-fields",
  categoryGroup: "wow-auction-house-category-group",
  categorySkeleton: "wow-auction-house-category-skeleton",
  gearGroup: "wow-auction-house-gear-group",
  gearSkeleton: "wow-auction-house-gear-skeleton",
  bisBadge: "wow-auction-house-bis-badge",
  picksSkeleton: "wow-auction-house-picks-skeleton",
} as const;

/** The list keeps the Items list's short window of mounted rows: a house has about 9,100 items. */
export const AUCTION_LIST_WINDOW = ITEMS_LIST_WINDOW;
export const AUCTION_ROW_ICON_SIZE = 40;
/** Corner radii of a row's top-pick tag and of its needs tag. */
export const AUCTION_BIS_BADGE_RADIUS = 999;
export const AUCTION_NEEDS_BADGE_RADIUS = 4;
/** Lines of an item's name in a row before it is cut short. */
export const AUCTION_ROW_NAME_LINES = 2;
/** Rows a loading outline draws. */
export const AUCTION_SKELETON_ROWS = 8;

/** The phone's own words for the Auction house screen; the website's shared words stay in the shared copy. */
export const AUCTION_MESSAGES = {
  ...RETRY_MESSAGES,
  loading: "Loading auction prices",
  withoutPrices: "no prices to list",
  pricesError: "Couldn't load auction prices. Check your connection and try again.",
  qualitiesError: "Couldn't load the item qualities. Check your connection and try again.",
  noLongerOnSale: "No longer on sale on this house.",
  noFigure: "unknown",
  marketValue: "Market value",
  cheapest: "Cheapest",
  onSale: "On sale",
  sortSheetTitle: "Sort by",
} as const;

export const AUCTION_NOTE = {
  title: "How these prices work",
  paragraphs: [
    ["Market value is what an item costs on this auction house: the cheapest 10% of the units on sale sit at or below it, so one odd listing can't move it."],
    ["Each house is its own market: Alliance, Horde and Blackwater (the neutral goblin houses) have different prices."],
    ["Prices come from Blizzard's auction house snapshots, for the US only, and fill in within a few hours."],
  ],
} as const;
