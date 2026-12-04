import type { FarmData } from "./farmData";
import type { RecipeEntry } from "../recipes/recipeEntry";
import type { PlayerFaction } from "../worldMap";

export interface FarmPlanInput {
  entry: RecipeEntry;
  data: Pick<FarmData, "crafting" | "foodSources" | "farm">;
  /** Whose vendors count. */
  faction: PlayerFaction;
}
