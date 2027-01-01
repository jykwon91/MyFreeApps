import type { SourceLookup } from "../../data/sourceDecode";
import type { FoodRecord } from "../food";

/** What Cooking's part of the plan and the profession books read: every food, and where the recipes and books come from. */
export interface GoalFoodData {
  foods: readonly FoodRecord[];
  sources: SourceLookup;
}
