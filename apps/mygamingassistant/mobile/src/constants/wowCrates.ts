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
  /** A bundle's price when its material has none. */
  noPrice: "No price",
  bundlesNoun: "bundles",
  cheapestBundle: "Cheapest bundle",
} as const;

/** "5s (Apprentice), 10s (Journeyman) or 20s (Artisan)": a list with "or" before the last. */
function joinOr(items: readonly string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

const TIER_NAMES = CRATE_TIERS.map((tier) => CRATE_TIER_LABEL[tier]);
const REFUNDS = CRATE_TIERS.map((tier) => `${formatPrice(CRATE_REFUNDS[tier])} (${CRATE_TIER_LABEL[tier]})`);
const REWARDS = (quality: "common" | "uncommon") => joinOr(CRATE_TIERS.map((tier) => String(CRATE_REWARDS[tier][quality])));

export const CRATES_NOTE = {
  title: "How crates are priced",
  paragraphs: [
    ["A Waylaid Crate fills with any one of its bundles, so each bundle is priced and the cheapest one is picked for you."],
    [`Handing a crate in pays back ${joinOr(REFUNDS)}, and that comes off the total. The total is the crate plus its cheapest bundle, less the refund, and is shown only when both have a price. When the refund is worth more, it reads as a profit.`],
    [`A crate pays ${REWARDS("common")} rewards at ${joinOr(TIER_NAMES)}; an uncommon crate pays ${REWARDS("uncommon")}. The cost per reward is the total over those rewards, and it is what the crates are ordered by.`],
  ],
} as const;
