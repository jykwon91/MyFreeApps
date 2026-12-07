import { CRATE_REFUNDS } from "@mygamingassistant/api-client/wow/data/professions/crates/crateRefunds";
import { CRATE_REWARDS } from "@mygamingassistant/api-client/wow/data/professions/crates/crateRewards";
import { CRATE_TIER_LABEL, CRATE_TIERS } from "@mygamingassistant/api-client/wow/data/professions/crates/crateTiers";
import { formatPrice } from "@mygamingassistant/api-client/wow/crafting/matPrices";

export const CRATES_PATH = "/wow-forever/crates";
export const CRATES_TITLE = "Waylaid crates";

export const CRATES_TEST_ID = "wow-crates";
export const CRATES_TEST_IDS = {
  houseSwitch: "wow-crates-switch",
  search: "wow-crates-search",
  tiers: "wow-crates-tiers",
  count: "wow-crates-count",
  card: "wow-crates-card",
  perReward: "wow-crates-per-reward",
  bundle: "wow-crates-bundle",
  cheapest: "wow-crates-cheapest",
} as const;

/** The phone's own words for the Crates screen; the website's shared words stay in the shared copy. */
export const CRATES_MESSAGES = {
  withoutPrices: "showing crates without prices",
  searchLabel: "Search crates",
  searchPlaceholder: "Crate or material name",
  noun: "crates",
  noTotal: "No total",
  noPerReward: "No per-reward price",
  /** A bundle's price when its material has none. */
  noPrice: "No price",
  /** The same, inside a sentence. */
  noPriceInline: "no price",
  cheapestBundle: "Cheapest bundle",
  showAllBundles: (count: number) => `Show all ${count} bundles`,
} as const;

const TIER_PAYS = CRATE_TIERS.map((tier) => `${CRATE_TIER_LABEL[tier]} ${CRATE_REWARDS[tier].common} (${CRATE_REWARDS[tier].uncommon} for an uncommon crate)`);
const TIER_REFUNDS = CRATE_TIERS.map((tier) => `${formatPrice(CRATE_REFUNDS[tier])} (${CRATE_TIER_LABEL[tier]})`);

export const CRATES_NOTE = {
  title: "How crates are priced",
  paragraphs: [
    ["A Waylaid Crate fills with any one of its bundles, so each bundle is priced and the cheapest one is picked for you."],
    [`Handing a crate in pays coin back, ${TIER_REFUNDS.join(", ")}, and that comes off the total. The total is the crate plus its cheapest bundle, less the refund, and is shown only when both have a price. When the refund is worth more, it reads as a profit.`],
    [`Each crate pays rewards by its tier and quality: ${TIER_PAYS.join(", ")}. The cost per reward is the total over those rewards, and it is what the crates are ordered by.`],
  ],
} as const;
