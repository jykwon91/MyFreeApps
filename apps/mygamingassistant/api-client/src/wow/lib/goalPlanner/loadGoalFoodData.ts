import type { GoalFoodData } from "../../types/goalPlanner/goalFoodData";

let cached: Promise<GoalFoodData> | null = null;

async function load(): Promise<GoalFoodData> {
  const [food, sources] = await Promise.all([import("../../data/food/foodData"), import("../../data/food/recipeSourceData")]);
  return { foods: food.FOODS, sources: sources.FOOD_SOURCES };
}

/** The food data the plan reads, loaded once in its own chunks (a failed load is tried again next time). */
export function loadGoalFoodData(): Promise<GoalFoodData> {
  if (!cached) {
    cached = load().catch((error: unknown) => {
      cached = null;
      throw error;
    });
  }
  return cached;
}
