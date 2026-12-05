import { useCallback } from "react";
import { loadCraftingData } from "../crafting/loadCraftingData";
import type { CraftingProfession } from "../types/crafting";
import type { CraftingData } from "../types/craftingData";
import type { RetryableLoad } from "../types/shared/retryableLoad";
import { useRetryableLoad } from "./useRetryableLoad";

/** The generated recipe, trainer and source data for one crafting profession. */
export function useCraftingData(profession: CraftingProfession): RetryableLoad<CraftingData> {
  const load = useCallback(() => loadCraftingData(profession), [profession]);
  return useRetryableLoad(load);
}
