import { access, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadAllCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { PRICES_ADDON_DATA_FILE, PRICES_ADDON_FOLDER } from "@/games/wow-forever/data/auctionHouse/pricesAddonFiles";
import { DEFAULT_PRICE_SERVER } from "@mygamingassistant/api-client/wow/data/priceServers";
import { PRICE_FACTIONS } from "@mygamingassistant/api-client/wow/data/priceFactions";
import { loadDisenchantTables } from "@mygamingassistant/api-client/wow/lib/auctionHouse/loadDisenchantTables";
import { addonPriceLua } from "@mygamingassistant/api-client/wow/lib/auctionHouse/addonPriceLua";
import { loadQuestItemObjectives } from "@mygamingassistant/api-client/wow/lib/auctionHouse/loadQuestItemObjectives";
import type { PriceHouse } from "@mygamingassistant/api-client/wow/types/priceHouse";
import type { PriceListResponse } from "@mygamingassistant/api-client/wow/types/priceListResponse";

/**
 * Rewrites `<addonsDir>\MGAPrices\Data.lua` with every house's current prices — the
 * same file the site's "Download the addon" button builds. Fails if the addon isn't
 * installed there, and writes a temp file then renames it so the game never reads half a file.
 * Returns the path written.
 */
export async function refreshPricesAddon(
  addonsDir: string,
  fetchHouse: (house: PriceHouse) => Promise<PriceListResponse>,
): Promise<string> {
  const addonDir = path.join(addonsDir, PRICES_ADDON_FOLDER);
  await access(addonDir).catch(() => {
    throw new Error(`MGA Prices isn't installed at ${addonDir} — download it from the site first`);
  });
  const [houses, crafting, questItems] = await Promise.all([
    Promise.all(PRICE_FACTIONS.map((faction) => fetchHouse({ server: DEFAULT_PRICE_SERVER, faction }))),
    loadAllCraftingData(),
    loadQuestItemObjectives(),
  ]);
  const disenchant = loadDisenchantTables();
  const target = path.join(addonDir, PRICES_ADDON_DATA_FILE);
  const temp = `${target}.tmp`;
  await writeFile(temp, addonPriceLua(houses, crafting, disenchant, questItems), "utf8");
  await rename(temp, target);
  return target;
}
