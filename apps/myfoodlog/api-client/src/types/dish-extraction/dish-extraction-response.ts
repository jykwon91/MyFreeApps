import type { Reaction } from "../reaction";
import type { ExtractedDish } from "./extracted-dish";

/** What POST /visits/extract-dishes read out of the transcript: at most 20 dishes, all already cleaned. */
export interface DishExtractionResponse {
  dishes: ExtractedDish[];
  would_return: Reaction | null;
  notes: string | null;
}
