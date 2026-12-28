import { useCallback, useMemo } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { ENTRIES_PAGE_SIZE } from "@myquicklist/api-client/constants/entryLimits";
import { NEXT_PAGE_DIRECTION } from "@myquicklist/api-client/constants/infiniteQueryDirection";
import { useLazyPeekEntriesQuery, useListEntriesInfiniteQuery } from "@myquicklist/api-client/store/entriesApi";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { ListEntriesArgs } from "@myquicklist/api-client/types/entry/list-entries-args";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import type { EntryListing } from "@/types/entry-listing";
import { useEntryFeedback } from "./useEntryFeedback";
import { usePollPendingEntries } from "./usePollPendingEntries";
import { useSortAnnouncements } from "./useSortAnnouncements";

const NO_ENTRIES: readonly Entry[] = [];

/**
 * One GET /entries listing, page by page. While a note in it is being sorted,
 * its first page is looked at again every 2 s (the rows change in place), and
 * the page's live region says where such notes end up. `null` loads nothing.
 */
export function useEntryListing(args: ListEntriesArgs | null, listsById: ReadonlyMap<string, QuickList>): EntryListing {
  const { announce } = useEntryFeedback();
  const query = useListEntriesInfiniteQuery(args ?? skipToken);
  const [peek] = useLazyPeekEntriesQuery();
  const entries = useMemo(() => query.data?.pages.flatMap((page) => page.items), [query.data]);
  const argsKey = JSON.stringify(args);
  const poll = useCallback(() => {
    const listing = JSON.parse(argsKey) as ListEntriesArgs | null;
    if (listing !== null) void peek({ listing, limit: ENTRIES_PAGE_SIZE });
  }, [argsKey, peek]);
  const stalledIds = usePollPendingEntries(entries ?? NO_ENTRIES, poll);
  useSortAnnouncements(entries ?? NO_ENTRIES, listsById, announce);
  const { refetch, fetchNextPage } = query;
  // The last fetch failed and it was a next page (as @platform/core's describeInfinitePages reads it).
  const isNextPageError = query.isError && query.direction === NEXT_PAGE_DIRECTION;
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
