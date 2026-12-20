import type { FoodPageData } from "../types/foodPageData";

let cached: Promise<FoodPageData> | null = null;

async function load(): Promise<FoodPageData> {
  const [food, consumables, sources] = await Promise.all([
    import("../data/food/foodData"),
    import("../data/food/consumableData"),
    import("../data/food/recipeSourceData"),
  ]);
  return {
    foods: food.FOODS,
    trainerSkills: food.TRAINER_SKILLS,
    consumables: consumables.CONSUMABLES,
    sources: sources.FOOD_SOURCES,
    build: food.FOOD_DATA_BUILD,
    sourcesName: sources.RECIPE_SOURCE_DATA.split("@")[0],
  };
}

/** What the food pages read, loaded once and in their own chunks (a failed load is tried again next time). */
export function loadFoodPageData(): Promise<FoodPageData> {
  if (!cached) {
    cached = load().catch((error: unknown) => {
      cached = null;
      throw error;
    });
  }
  return cached;
}
