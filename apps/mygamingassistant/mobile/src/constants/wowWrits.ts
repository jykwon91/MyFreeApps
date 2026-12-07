import { NO_PRICE_TEXT } from "@mygamingassistant/api-client/wow/data/prices/priceCopy";
import { WRIT_DEAL_THRESHOLD_LABEL } from "@mygamingassistant/api-client/wow/data/professions/writs/writDealThresholds";
import { WRIT_TIER_LABEL, WRIT_TIERS } from "@mygamingassistant/api-client/wow/data/professions/writs/writTiers";
import { WRIT_NO_TURN_IN } from "@mygamingassistant/api-client/wow/data/professions/writs/writsCopy";
import { ITEMS_LIST_WINDOW } from "./wowItems";

export const WRITS_PATH = "/wow-forever/writs";
export const WRITS_TITLE = "Crafting writs";

export const WRITS_TEST_ID = "wow-writs";
export const WRITS_TEST_IDS = {
  houseSwitch: "wow-writs-switch",
  search: "wow-writs-search",
  tiers: "wow-writs-tiers",
  filterBar: "wow-writs-filter-bar",
  count: "wow-writs-count",
  card: "wow-writs-card",
  tier: "wow-writs-tier",
  deal: "wow-writs-deal",
  total: "wow-writs-total",
  breakdown: "wow-writs-breakdown",
  unknownItem: "wow-writs-unknown-item",
  turnIn: "wow-writs-turn-in",
  filters: "wow-writs-filters",
  skeletonLink: "wow-writs-skeleton-link",
} as const;

/** 150 cards, each with two item links: the list keeps the Items list's short window of mounted rows. */
export const WRITS_LIST_WINDOW = ITEMS_LIST_WINDOW;
/** Cards a loading outline draws, when the deals filter has to wait for prices. */
export const WRITS_SKELETON_ROWS = 4;

export const WRIT_FILTER_KIND = { deals: "deals", location: "location" } as const;

/** The phone's own words for the Writs screen; the website's shared words stay in the shared copy. */
export const WRITS_MESSAGES = {
  loading: "Loading writs",
  withoutPrices: "showing writs without prices",
  searchLabel: "Search writs",
  searchPlaceholder: "Writ or item name",
  noun: "writs",
  askFor: "Asks for",
  noTotal: "No total",
  noPrice: NO_PRICE_TEXT,
  dealsOnly: "Only deals",
  dealsOnlyHint: "Writs where the writ and its item cost less together than the tier's deal price.",
  locationLegend: "Turn-in location",
  deal: "Deal",
  dealSpoken: (tier: (typeof WRIT_TIERS)[number]) => `Deal, under ${WRIT_DEAL_THRESHOLD_LABEL[tier]} for ${WRIT_TIER_LABEL[tier]} writs`,
  turnIn: "Hand in",
  notKnown: WRIT_NO_TURN_IN,
} as const;

const DEAL_TIERS = WRIT_TIERS.map((tier) => `${WRIT_DEAL_THRESHOLD_LABEL[tier]} (${WRIT_TIER_LABEL[tier]})`);

export const WRITS_NOTE = {
  title: "How writs are priced",
  paragraphs: [
    ["Each writ is a quest item that asks for one crafted item. The total is what the writ and that item cost on this auction house, and it is shown only when both have a price."],
    [`A writ is a deal when the total is under ${DEAL_TIERS.slice(0, -1).join(", ")} or ${DEAL_TIERS[DEAL_TIERS.length - 1]}.`],
    ["Where a writ is handed in is recorded in game by MGA Dungeon Quests. A writ shows its turn-in spot once one has been seen, and the location filter appears when any have."],
  ],
} as const;
