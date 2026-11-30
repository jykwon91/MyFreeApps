import type { FarmData } from "@/games/wow-forever/types/farm/farmData";
import type { RecipeEntry } from "@/games/wow-forever/types/recipes/recipeEntry";
import type { PlayerFaction } from "@/games/wow-forever/types/worldMap";

export interface FarmPlanInput {
  entry: RecipeEntry;
  data: Pick<FarmData, "crafting" | "foodSources" | "farm">;
  /** Whose vendors count. */
  faction: PlayerFaction;
}
