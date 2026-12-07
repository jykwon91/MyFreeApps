import { ITEM_MESSAGES } from "../constants/wowItems";

/** Names what clearing would drop: the search words, the filters or both. Null when neither is on. */
export function clearItemsLabel(hasQuery: boolean, hasFilters: boolean): string | null {
  if (hasQuery && hasFilters) return ITEM_MESSAGES.clearSearchAndFilters;
  if (hasQuery) return ITEM_MESSAGES.clearSearch;
  return hasFilters ? ITEM_MESSAGES.clearFilters : null;
}
