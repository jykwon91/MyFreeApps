import { useState } from "react";
import { showError, showSuccess } from "@platform/ui";
import { loadAllCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { PRICES_ADDON_ZIP_NAME } from "@/games/wow-forever/data/auctionHouse/pricesAddonFiles";
import { DEFAULT_PRICE_SERVER } from "@mygamingassistant/api-client/wow/data/priceServers";
import { PRICE_FACTIONS } from "@mygamingassistant/api-client/wow/data/priceFactions";
import { fetchAskPrices } from "@mygamingassistant/api-client/wow/lib/ask/askLiveData";
import { loadDisenchantTables } from "@mygamingassistant/api-client/wow/lib/auctionHouse/loadDisenchantTables";
import { loadQuestItemObjectives } from "@mygamingassistant/api-client/wow/lib/auctionHouse/loadQuestItemObjectives";
import { pricesAddonZip } from "@/games/wow-forever/lib/auctionHouse/pricesAddonZip";
import { downloadZip } from "@/lib/downloadBlob";
import { store } from "@/lib/store";

/**
 * Fetches every house's prices (and loads the recipe data for the crafting-demand lines,
 * disenchant tables for the three-way verdict, and quest item objectives for the quest AH block)
 * and downloads the MGA Prices addon with them inside.
 */
export function useDownloadPricesAddon(): { download: () => Promise<void>; downloading: boolean } {
  const [downloading, setDownloading] = useState(false);

  async function download() {
    setDownloading(true);
    try {
      const [houses, crafting, questItems] = await Promise.all([
        Promise.all(PRICE_FACTIONS.map((faction) => fetchAskPrices(store.dispatch, { server: DEFAULT_PRICE_SERVER, faction }))),
        loadAllCraftingData(),
        loadQuestItemObjectives(),
      ]);
      const disenchant = loadDisenchantTables();
      const zip = pricesAddonZip(houses, crafting, disenchant, questItems);
      downloadZip(zip, PRICES_ADDON_ZIP_NAME);
      showSuccess("MGA Prices is downloading. Unzip it into your AddOns folder.");
    } catch {
      showError("Couldn't get the prices for the addon. Try again.");
    } finally {
      setDownloading(false);
    }
  }

  return { download, downloading };
}
