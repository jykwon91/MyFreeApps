import { loadAllCraftingData } from "@/games/wow-forever/crafting/loadCraftingData";
import { createFarmLookup } from "@/games/wow-forever/lib/farm/createFarmLookup";
import { loadRecipeBook } from "@/games/wow-forever/lib/recipes/loadRecipeBook";
import type { FarmData } from "@/games/wow-forever/types/farm/farmData";
import type { RawFarmFile } from "@/games/wow-forever/types/farm/rawFarmFile";

let cached: Promise<FarmData> | null = null;

async function load(): Promise<FarmData> {
  const [entries, crafting, food, drops] = await Promise.all([
    loadRecipeBook(),
    loadAllCraftingData(),
    import("@/games/wow-forever/data/food/recipeSourceData"),
    import("@/games/wow-forever/data/farm/classic/farmDrops.json"),
  ]);
  return { entries, crafting, foodSources: food.FOOD_SOURCES, farm: createFarmLookup(drops.default as unknown as RawFarmFile) };
}

/** The farm page's data, loaded once (a failed load is tried again next time). */
export function loadFarmData(): Promise<FarmData> {
  if (!cached) {
    cached = load().catch((error: unknown) => {
      cached = null;
      throw error;
    });
  }
  return cached;
}
