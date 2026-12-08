import { rareFilterChips } from "@mygamingassistant/api-client/wow/lib/rares/rareFilterChips";
import type { RareFilters } from "@mygamingassistant/api-client/wow/types/rares/rareFilters";
import { withChipKinds } from "./withChipKinds";

/**
 * The rare filters that are on, as the chips above the list. The chips, the Filters button's count and the empty state's wording
 * all read this one list, so they always agree ("Fits my level" is none of them until a level is set).
 */
export function rareFilterBarChips(filters: RareFilters, playerLevel: number | null) {
  return withChipKinds(rareFilterChips(filters, playerLevel));
}
