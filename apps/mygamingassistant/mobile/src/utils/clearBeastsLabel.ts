import { PET_MESSAGES } from "../constants/wowHunterPets";

/** Names what clearing would drop: the search words, the family or both. Null when neither is set. */
export function clearBeastsLabel(hasQuery: boolean, hasFamily: boolean): string | null {
  if (hasQuery && hasFamily) return PET_MESSAGES.clearSearchAndFamily;
  if (hasQuery) return PET_MESSAGES.clearSearch;
  return hasFamily ? PET_MESSAGES.clearFamily : null;
}
