import { auctionList } from "./wowAuctionFixtures";

/**
 * Prices (copper) for a few real crates of `crates.json` and their materials:
 * 248682 Apprentice Herbs (5 rewards): crate 10s, cheapest bundle 20 x Peacebloom 5s -> total 10s, 2s a reward.
 * 248683 Apprentice Ore (5): total 45s, 9s a reward. 248706 Journeyman Ingots (uncommon, 20): total 2g 70s, 13s 50c a reward.
 * 248684 Apprentice Textiles: the refund is worth more than the crate and its bundle, so it is a profit of 2s (40c a reward).
 * 248685 Apprentice Curiosities: the crate has a price and none of its bundles does. 248686 Journeyman Herbs: a bundle has a price and the crate does not.
 */
export const CRATE_PRICE_ROWS = [
  [248_682, 1_000, 900, 3, 2, "Waylaid Crate: Apprentice Herbs"],
  [2_447, 25, 20, 800, 40, "Peacebloom"],
  [765, 80, 70, 500, 30, "Silverleaf"],
  [2_449, 70, 60, 400, 20, "Earthroot"],
  [248_683, 3_000, 2_900, 3, 2, "Waylaid Crate: Apprentice Ore"],
  [2_770, 100, 90, 900, 40, "Copper Ore"],
  [2_771, 200, 190, 600, 30, "Tin Ore"],
  [248_684, 100, 90, 3, 2, "Waylaid Crate: Apprentice Textiles"],
  [2_589, 5, 4, 9_000, 200, "Linen Cloth"],
  [248_685, 800, 700, 3, 2, "Waylaid Crate: Apprentice Curiosities"],
  [3_820, 100, 90, 300, 20, "Stranglekelp"],
  [248_706, 20_000, 19_000, 3, 2, "Waylaid Crate: Journeyman Ingots"],
  [2_842, 1_000, 900, 100, 10, "Silver Bar"],
  [3_575, 400, 350, 300, 20, "Iron Bar"],
] as const;

export const CRATE_PRICES = auctionList(CRATE_PRICE_ROWS);
