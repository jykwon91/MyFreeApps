import type { CraftingFile, CraftingProfession } from "../types/crafting";

// Each profession's data is ~100–200 KB, so it loads only when its guide (or Ask) needs it.
export const CRAFTING_RECIPE_FILES: Readonly<Record<CraftingProfession, () => Promise<{ default: unknown }>>> = {
  tailoring: () => import("../data/professions/crafting/tailoring.json"),
  enchanting: () => import("../data/professions/crafting/enchanting.json"),
  alchemy: () => import("../data/professions/crafting/alchemy.json"),
  blacksmithing: () => import("../data/professions/crafting/blacksmithing.json"),
  leatherworking: () => import("../data/professions/crafting/leatherworking.json"),
  engineering: () => import("../data/professions/crafting/engineering.json"),
  firstaid: () => import("../data/professions/crafting/firstaid.json"),
};

/** One profession's recipe file alone: enough to colour recipes by skill, without the trainers or Classic sources. Its own module, so a screen that only needs the recipes doesn't bundle the sources. */
export async function loadCraftingRecipeFile(profession: CraftingProfession): Promise<CraftingFile> {
  return (await CRAFTING_RECIPE_FILES[profession]()).default as CraftingFile;
}
