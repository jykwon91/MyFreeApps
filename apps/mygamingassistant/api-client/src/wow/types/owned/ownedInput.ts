import type { AdvisorBags } from "../advisor/advisorBags";

/** What `buildOwnedItems` works from. */
export interface OwnedInput {
  /** "Test Character"; null with nobody selected. */
  character: string | null;
  /** False when the page plans for a class other than the selected character's. */
  sameClass: boolean;
  /** Item ids worn now; null until Blizzard has answered. */
  worn: readonly number[] | null;
  /** The character's saved reading, or null when none was added. */
  bags: AdvisorBags | null;
  /** ms. */
  now: number;
}
