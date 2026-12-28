import type { EntryListing } from "@myquicklist/api-client/types/entry/entry-listing";

/** The Lists tab's listings (useListsListings): the search's, or the chosen list's open and done notes. */
export interface ListsListings {
  search: EntryListing;
  open: EntryListing;
  /** A checklist's done notes, looked up once shown (or to tell "All done" from "Nothing here yet"). */
  done: EntryListing;
  isDoneShown: boolean;
  toggleDone: () => void;
  /** Reloads whichever listings are showing. */
  refresh: () => Promise<unknown>;
}
