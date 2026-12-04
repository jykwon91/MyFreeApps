import type { CrateTier } from "./crateTier";

/** The crates grid's filters; null = not filtering on it. */
export interface CrateFilters {
  tier: CrateTier | null;
  /** The search box text, trimmed; "" = not searching. */
  query: string;
}
