import type { Reaction } from "../reaction";

/** One GET /search; each combination is its own cached listing. */
export interface SearchArgs {
  q: string;
  reaction?: Reaction;
}
