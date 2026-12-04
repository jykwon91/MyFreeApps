import type { SourceLookup } from "../data/sourceDecode";
import type { CraftingFile, CraftRecipe, TrainerSkills } from "./crafting";

/** One crafting profession's generated recipe, trainer and source data. */
export interface CraftingData {
  file: CraftingFile;
  recipes: ReadonlyMap<number, CraftRecipe>;
  trainerSkills: TrainerSkills;
  sources: SourceLookup;
}
