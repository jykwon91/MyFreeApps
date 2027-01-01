import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { EntryListing } from "@myquicklist/api-client/types/entry/entry-listing";
import type { LIST_SECTION } from "../constants/listSection";

/** One section of the Lists tab's list: a listing and the rows it shows. */
export interface ListingSection {
  key: (typeof LIST_SECTION)[keyof typeof LIST_SECTION];
  listing: EntryListing;
  /** Its loaded notes, leaving out any waiting on an Undo; none for a closed "Show done". */
  data: readonly Entry[];
  /** False for the done notes while "Show done" is closed: only its toggle shows. */
  isExpanded: boolean;
}
