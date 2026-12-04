import type { BisRank } from "./bisRank";

/** `?bis=` — any of the top three picks, or exactly the 1st, 2nd or 3rd. */
export type BisChoice = "any" | BisRank;
