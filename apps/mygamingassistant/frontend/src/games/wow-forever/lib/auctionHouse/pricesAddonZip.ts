import {
  PRICES_ADDON_DATA_FILE,
  PRICES_ADDON_FILES,
  PRICES_ADDON_FOLDER,
} from "@/games/wow-forever/data/auctionHouse/pricesAddonFiles";
import { zipAddonFolder } from "@/games/wow-forever/lib/addons/zipAddonFolder";
import { addonPriceLua } from "@mygamingassistant/api-client/wow/lib/auctionHouse/addonPriceLua";
import type { QuestItemObjective } from "@mygamingassistant/api-client/wow/lib/auctionHouse/loadQuestItemObjectives";
import type { CraftingByProfession } from "@mygamingassistant/api-client/wow/types/auctionHouse/craftingByProfession";
import type { DisenchantTables } from "@mygamingassistant/api-client/wow/types/auctionHouse/disenchantTables";
import type { PriceListResponse } from "@mygamingassistant/api-client/wow/types/priceListResponse";

/** The addon folder, zipped, with `Data.lua` holding these houses' prices, crafting demand, disenchant tables, and quest item objectives. Unzips straight into `Interface\AddOns`. */
export function pricesAddonZip(
  houses: readonly PriceListResponse[],
  crafting: CraftingByProfession,
  disenchant?: DisenchantTables,
  questItems?: ReadonlyMap<number, readonly QuestItemObjective[]>,
): Uint8Array {
  return zipAddonFolder(PRICES_ADDON_FOLDER, {
    ...PRICES_ADDON_FILES,
    [PRICES_ADDON_DATA_FILE]: addonPriceLua(houses, crafting, disenchant, questItems),
  });
}
