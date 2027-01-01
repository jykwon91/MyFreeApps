import type { FoodRecord } from "../types/food";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** Every cooked food (~85 KB), loaded once in its own chunk (a failed load is tried again next time). */
export const loadFoods = memoizeUntilFailure<readonly FoodRecord[]>(() => import("../data/food/foodData").then((m) => m.FOODS));
