import type { GoalFoodData } from "../../types/goalPlanner/goalFoodData";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

async function load(): Promise<GoalFoodData> {
  const [food, sources] = await Promise.all([import("../../data/food/foodData"), import("../../data/food/recipeSourceData")]);
  return { foods: food.FOODS, sources: sources.FOOD_SOURCES };
}

/** The food data the plan reads, loaded once in its own chunks (a failed load is tried again next time). */
export const loadGoalFoodData = memoizeUntilFailure<GoalFoodData>(load);
