import type { Entry } from "@myquicklist/api-client/types/entry/entry";

/** One GET /entries listing as a screen needs it (useEntryListing). */
export interface EntryListing {
  entries: readonly Entry[] | undefined;
  /** How many notes are loaded. */
  shownCount: number;
  /** client_ids of pending notes past the polling window. */
  stalledIds: ReadonlySet<string>;
  isLoading: boolean;
  isError: boolean;
  isRetrying: boolean;
  retry: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isNextPageError: boolean;
  loadMore: () => void;
}
