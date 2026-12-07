import { FILTER_MESSAGES } from "../constants/filters";

/** Names what clearing would drop: the search words, the filters or both. Null when neither is on. */
export function clearSearchLabel(hasQuery: boolean, hasFilters: boolean): string | null {
  if (hasQuery && hasFilters) return FILTER_MESSAGES.clearSearchAndFilters;
  if (hasQuery) return FILTER_MESSAGES.clearSearch;
  return hasFilters ? FILTER_MESSAGES.clearFilters : null;
}
