import type { Reaction } from "../reaction";

/** A dish with its visit and place, or (dish_* null) a visit that matched by its notes or its place's name. */
export interface SearchHit {
  dish_id: string | null;
  dish_name: string | null;
  dish_reaction: Reaction | null;
  visit_id: string;
  visited_at: string;
  visit_reaction: Reaction | null;
  place_id: string;
  place_name: string;
}
