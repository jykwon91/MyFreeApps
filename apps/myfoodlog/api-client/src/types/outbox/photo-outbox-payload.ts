import type { VisitRecipe } from "./visit-recipe";

/** The photo's file is the row's `file_uri`. */
export interface PhotoOutboxPayload {
  recipe: VisitRecipe;
  taken_at: string | null;
}
