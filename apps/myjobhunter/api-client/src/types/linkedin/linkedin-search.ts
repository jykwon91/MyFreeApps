import type { LinkedInSearchPreset } from "./linkedin-search-preset";

/** A preset with the words as the user has them now, and where they lead. */
export interface LinkedInSearch extends LinkedInSearchPreset {
  /** Null while there are no words to search. */
  url: string | null;
}
