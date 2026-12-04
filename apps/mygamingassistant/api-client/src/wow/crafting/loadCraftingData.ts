import { createSourceLookup, type RawSourcesFile } from "../data/sourceDecode";
import type { CraftingByProfession } from "../types/auctionHouse/craftingByProfession";
import type { CraftingFile, CraftingProfession, TrainerSkills } from "../types/crafting";
import type { CraftingData } from "../types/craftingData";

// Each profession's data is ~100–200 KB, so it loads only when its guide (or Ask) needs it.
const RECIPE_FILES: Readonly<Record<CraftingProfession, () => Promise<{ default: unknown }>>> = {
  tailoring: () => import("../data/professions/crafting/tailoring.json"),
  enchanting: () => import("../data/professions/crafting/enchanting.json"),
  alchemy: () => import("../data/professions/crafting/alchemy.json"),
  blacksmithing: () => import("../data/professions/crafting/blacksmithing.json"),
  leatherworking: () => import("../data/professions/crafting/leatherworking.json"),
  engineering: () => import("../data/professions/crafting/engineering.json"),
  firstaid: () => import("../data/professions/crafting/firstaid.json"),
};

/** Every crafting profession's recipe file alone (no trainers or sources) — for a lookup by recipe item. */
export async function loadAllCraftingFiles(): Promise<ReadonlyMap<CraftingProfession, CraftingFile>> {
  const professions = Object.keys(RECIPE_FILES) as CraftingProfession[];
  const loaded = await Promise.all(professions.map((p) => RECIPE_FILES[p]()));
  return new Map(professions.map((p, i) => [p, loaded[i].default as CraftingFile]));
}

/** The generated recipe, trainer and source data for one crafting profession. */
export async function loadCraftingData(profession: CraftingProfession): Promise<CraftingData> {
  const [recipes, skills, sources] = await Promise.all([
    RECIPE_FILES[profession](),
    import("../data/professions/crafting/classic/trainerSkills.json"),
    import("../data/professions/crafting/classic/sources.json"),
  ]);
  const file = recipes.default as CraftingFile;
  const trainerSkills = (skills.default as unknown as Record<CraftingProfession, TrainerSkills>)[profession];
  return {
    file,
    recipes: new Map(file.recipes.map((r) => [r.spell, r])),
    trainerSkills,
    sources: createSourceLookup(sources.default as unknown as RawSourcesFile),
  };
}

/** Every crafting profession's data, for the MGA Prices addon's crafting-demand lines. */
export async function loadAllCraftingData(): Promise<CraftingByProfession> {
  const professions = Object.keys(RECIPE_FILES) as CraftingProfession[];
  const loaded = await Promise.all(professions.map(loadCraftingData));
  return new Map(professions.map((profession, i) => [profession, loaded[i]]));
}
