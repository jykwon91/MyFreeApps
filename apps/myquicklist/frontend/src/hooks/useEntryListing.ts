import { useMemo } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { useListEntriesInfiniteQuery } from "@myquicklist/api-client/store/entriesApi";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { ListEntriesArgs } from "@myquicklist/api-client/types/entry/list-entries-args";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { usePollPendingEntries } from "./usePollPendingEntries";
import { useSortAnnouncements } from "./useSortAnnouncements";

const NO_ENTRIES: readonly Entry[] = [];

interface EntryListing {
  entries: readonly Entry[] | undefined;
  /** How many notes are loaded. */
  shownCount: number;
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

/**
 * One GET /entries listing, page by page, reloaded every 2 s while a note in
 * it is still being sorted, and announcing where such notes end up.
 */
export function useEntryListing(
  args: ListEntriesArgs | null,
  listsById: ReadonlyMap<string, QuickList>,
  announce: (text: string) => void,
): EntryListing {
  const query = useListEntriesInfiniteQuery(args ?? skipToken);
  const entries = useMemo(() => query.data?.pages.flatMap((page) => page.items), [query.data]);
  const refetch = query.refetch;
  const stalledIds = usePollPendingEntries(entries ?? NO_ENTRIES, refetch);
  useSortAnnouncements(entries ?? NO_ENTRIES, listsById, announce);
  const fetchNextPage = query.fetchNextPage;
  // The last fetch failed and it was a next page (as @platform/core's describeInfinitePages reads it).
  const isNextPageError = query.isError && query.direction === "forward";
  return {
    entries,
    shownCount: entries === undefined ? 0 : entries.length,
    stalledIds,
    isLoading: query.isLoading,
    isError: query.isError && !isNextPageError,
    isRetrying: query.isFetching,
    retry: () => void refetch(),
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    isNextPageError,
    loadMore: () => void fetchNextPage(),
  };
}
