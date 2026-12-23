import type { GuildRecipeSearch } from "./guildRecipeSearch";

/** What a phone's recipe search has to show: the last answer, whether a newer one is on its way, why there is none, and any wait. */
export interface GuildRecipeSearchState {
  /** The last answer for a search that is still the one typed or was just replaced; null before the first, after the text is cleared, or after a failure. */
  results: GuildRecipeSearch | null;
  /** A request for the current text is in flight. */
  isSearching: boolean;
  /** The current text's search failed (not a 429, which is a wait). */
  hasFailed: boolean;
  /** Milliseconds until searches are sent again after a 429; 0 when none are held back. */
  msLeft: number;
  retry: () => void;
}
