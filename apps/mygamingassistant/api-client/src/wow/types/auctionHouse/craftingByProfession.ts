import type { CraftingProfession } from "../crafting";
import type { CraftingData } from "../craftingData";

/** Every crafting profession's loaded recipe data. */
export type CraftingByProfession = ReadonlyMap<CraftingProfession, CraftingData>;
