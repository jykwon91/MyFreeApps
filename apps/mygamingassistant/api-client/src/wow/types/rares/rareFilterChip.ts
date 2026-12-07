import type { RareFilters } from "./rareFilters";

/** One active rare filter, in words. */
export interface RareFilterChip {
  key: "level" | "fitsMyLevel" | "confirmedOnly";
  label: string;
  /** The filters that clear it. */
  clears: Partial<RareFilters>;
}
