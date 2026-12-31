import type { DishSuggestion } from "./dish-suggestion";

/** What POST /visits/extract-dishes answers: suggestions for the visit's dishes, whether to go back, and its notes. */
export interface ExtractDishesResponse {
  dishes: DishSuggestion[];
  would_return: boolean | null;
  notes: string | null;
}
