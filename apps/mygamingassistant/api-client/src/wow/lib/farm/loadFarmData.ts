import { loadAllCraftingData } from "../../crafting/loadCraftingData";
import { createFarmLookup } from "./createFarmLookup";
import { loadRecipeBook } from "../recipes/loadRecipeBook";
import type { FarmData } from "../../types/farm/farmData";
import type { RawFarmFile } from "../../types/farm/rawFarmFile";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

async function load(): Promise<FarmData> {
  const [entries, crafting, food, drops] = await Promise.all([
    loadRecipeBook(),
    loadAllCraftingData(),
    import("../../data/food/recipeSourceData"),
    import("../../data/farm/classic/farmDrops.json"),
  ]);
  return { entries, crafting, foodSources: food.FOOD_SOURCES, farm: createFarmLookup(drops.default as unknown as RawFarmFile) };
}

/** The farm page's data, loaded once (a failed load is tried again next time). */
export const loadFarmData = memoizeUntilFailure<FarmData>(load);
