import type { Reaction } from "../reaction";

/** A dish the server picked out of a voice memo. A suggestion only: nothing is saved until the owner confirms it. */
export interface DishSuggestion {
  name: string;
  reaction: Reaction | null;
  order_again: boolean | null;
}
