import type { PreBisChoice } from "./preBisChoice";

export interface PreBisSlot {
  label: string;
  /** The best item there's a known pre-raid way to get; null when none of the ranked ones has one. */
  pick: PreBisChoice | null;
  /** The next such item. */
  fallback: PreBisChoice | null;
  /** Ranked above the pick but raid only, or with no known way. */
  skipped: readonly PreBisChoice[];
}
