import { createSourceLookup, type RawSourcesFile } from "../data/sourceDecode";
import { CRAFTING_RECIPE_FILES, loadCraftingRecipeFile } from "./loadCraftingRecipeFile";
import { recipesBySpell } from "./recipesBySpell";
import type { CraftingByProfession } from "../types/auctionHouse/craftingByProfession";
import type { CraftingFile, CraftingProfession, TrainerSkills } from "../types/crafting";
import type { CraftingData } from "../types/craftingData";

/** Every crafting profession's recipe file alone (no trainers or sources) — for a lookup by recipe item. */
export async function loadAllCraftingFiles(): Promise<ReadonlyMap<CraftingProfession, CraftingFile>> {
  const professions = Object.keys(CRAFTING_RECIPE_FILES) as CraftingProfession[];
  const loaded = await Promise.all(professions.map(loadCraftingRecipeFile));
  return new Map(professions.map((p, i) => [p, loaded[i]]));
}

/** The generated recipe, trainer and source data for one crafting profession. */
export async function loadCraftingData(profession: CraftingProfession): Promise<CraftingData> {
  const [file, skills, sources] = await Promise.all([
    loadCraftingRecipeFile(profession),
    import("../data/professions/crafting/classic/trainerSkills.json"),
    import("../data/professions/crafting/classic/sources.json"),
  ]);
  const trainerSkills = (skills.default as unknown as Record<CraftingProfession, TrainerSkills>)[profession];
  return {
    file,
    recipes: recipesBySpell(file),
    trainerSkills,
    sources: createSourceLookup(sources.default as unknown as RawSourcesFile),
  };
}

/** Every crafting profession's data, for the MGA Prices addon's crafting-demand lines. */
export async function loadAllCraftingData(): Promise<CraftingByProfession> {
  const professions = Object.keys(CRAFTING_RECIPE_FILES) as CraftingProfession[];
  const loaded = await Promise.all(professions.map(loadCraftingData));
  return new Map(professions.map((profession, i) => [profession, loaded[i]]));
}
