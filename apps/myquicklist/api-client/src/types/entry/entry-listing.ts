import type { Entry } from "./entry";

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
  /** Reloads the listing; resolves once it has (pull to refresh waits on it). */
  retry: () => Promise<unknown>;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isNextPageError: boolean;
  loadMore: () => void;
}
