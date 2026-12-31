import type { DishFields } from "../dish/dish-fields";
import type { VisitRecipe } from "./visit-recipe";

export interface DishOutboxPayload {
  recipe: VisitRecipe;
  dish: DishFields;
}
