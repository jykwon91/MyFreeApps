import type { WritsFile } from "@mygamingassistant/api-client/wow/types/writs/writsFile";
import { auctionList } from "./wowAuctionFixtures";

/**
 * Prices (copper) for a few real writs of `writs.json` and the items they ask for:
 * 264011 Journeyman, 4,500 together: a deal. 264012 Journeyman, 7,000: not one. 264013 Journeyman: its item has no price.
 * 264056 Expert, 9,000: a deal. 264117 Artisan, 19,000: a deal. 264116 Artisan asks for an item no one matched.
 */
export const WRIT_PRICE_ROWS = [
  [264_011, 2_000, 1_900, 3, 2, "Craftsman's Writ: Elixir of Ogre's Strength"],
  [3_391, 2_500, 2_400, 8, 4, "Elixir of Ogre Strength"],
  [264_012, 3_000, 2_900, 3, 2, "Craftsman's Writ: Elixir of Wisdom"],
  [3_383, 4_000, 3_900, 8, 4, "Elixir of Wisdom"],
  [264_013, 2_500, 2_400, 3, 2, "Craftsman's Writ: Lesser Mana Potion"],
  [264_056, 4_000, 3_900, 3, 2, "Craftsman's Writ: Frost Protection Potion"],
  [6_050, 5_000, 4_900, 8, 4, "Frost Protection Potion"],
  [264_116, 100, 90, 3, 2, "Craftsman's Writ: Potion of Demonslaying"],
  [264_117, 10_000, 9_900, 3, 2, "Craftsman's Writ: Dreamless Sleep Potion"],
  [12_190, 9_000, 8_900, 8, 4, "Dreamless Sleep Potion"],
] as const;

export const WRIT_PRICES = auctionList(WRIT_PRICE_ROWS);

/** Three writs, two of them handed in somewhere: quest 94004 on both factions' sides (the horde record first). */
export const WRITS_WITH_ZONES: WritsFile = {
  build: "test",
  attribution: "test",
  writs: [
    { id: 264_011, name: "Craftsman's Writ: Elixir of Ogre's Strength", tier: "journeyman", questId: 94_004, productName: "Elixir of Ogre's Strength", product: { id: 3_391, name: "Elixir of Ogre Strength" } },
    { id: 264_012, name: "Craftsman's Writ: Elixir of Wisdom", tier: "journeyman", questId: 94_212, productName: "Elixir of Wisdom", product: { id: 3_383, name: "Elixir of Wisdom" } },
    { id: 264_056, name: "Craftsman's Writ: Frost Protection Potion", tier: "expert", questId: 94_300, productName: "Frost Protection Potion", product: { id: 6_050, name: "Frost Protection Potion" } },
  ],
  turnIns: {
    "94004": [
      { zone: "Orgrimmar", map: 1, x: 51.2, y: 38.5, seen: "2026-11-19", faction: "horde" },
      { zone: "Stormwind City", map: 2, x: 62.1, y: 71.4, seen: "2026-11-20", faction: "alliance" },
    ],
    "94212": [{ zone: "Ironforge", map: 3, x: 49, y: 17.5, seen: "2026-11-21", faction: "alliance" }],
  },
};
