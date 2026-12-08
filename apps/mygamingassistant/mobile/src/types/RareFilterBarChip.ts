import type { RareFilters } from "@mygamingassistant/api-client/wow/types/rares/rareFilters";

/** A Rares filter that is on, with the filters that turn it off. */
export interface RareFilterBarChip {
  clears: Partial<RareFilters>;
}
