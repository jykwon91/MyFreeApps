import type { SimEffect } from "./simEffect";

/** An effect on a worn or tried item that the sim models on an assumption. */
export interface SimAssumedEffect extends SimEffect {
  /** The sim's rule for the line. */
  rule: string;
  /** What it takes for granted, with where a rate comes from. */
  assumption: string;
}
