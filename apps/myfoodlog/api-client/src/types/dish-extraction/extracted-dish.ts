import type { Reaction } from "../reaction";

/** One dish read out of a spoken review: a suggestion to confirm, not a saved dish (app.schemas.food_log.extracted_dish). */
export interface ExtractedDish {
  name: string;
  reaction: Reaction | null;
  order_again: boolean | null;
}
