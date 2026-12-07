import { CHANGE_MESSAGES } from "../constants/wowChanges";

/** Names what clearing would drop: the search words, the filters or both. Null when neither is on. */
export function clearChangesLabel(hasQuery: boolean, hasFilters: boolean): string | null {
  if (hasQuery && hasFilters) return CHANGE_MESSAGES.clearSearchAndFilters;
  if (hasQuery) return CHANGE_MESSAGES.clearSearch;
  return hasFilters ? CHANGE_MESSAGES.clearFilters : null;
}
