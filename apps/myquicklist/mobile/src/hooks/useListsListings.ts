import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import { useEntryListing } from "@myquicklist/api-client/hooks/useEntryListing";
import type { EntryListingOptions } from "@myquicklist/api-client/types/entry/entry-listing-options";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { useCallback, useState } from "react";
import type { ListsListings } from "../types/ListsListings";

/**
 * The Lists tab's GET /entries listings. A search lists every list's matching
 * notes; otherwise the chosen list's notes show, and on a checklist only the
 * open ones, with the done ones behind "Show done" (looked up early when
 * nothing is open, to tell "All done" from "Nothing here yet"). "Show done"
 * closes again on another list.
 */
export function useListsListings(
  selected: QuickList | undefined,
  query: string,
  listsById: ReadonlyMap<string, QuickList>,
  options: EntryListingOptions,
): ListsListings {
  const [doneShownFor, setDoneShownFor] = useState<string | null>(null);
  const isSearching = query !== "";
  const isChecklist = selected !== undefined && selected.kind === LIST_KIND.CHECKLIST;
  const search = useEntryListing(isSearching ? { q: query } : null, listsById, options);
  const listArgs = selected === undefined || isSearching ? null : { listId: selected.id, ...(isChecklist ? { done: false } : {}) };
  const open = useEntryListing(listArgs, listsById, options);
  const hasOpenListing = listArgs !== null;
  const isDoneShown = selected !== undefined && doneShownFor === selected.id;
  const nothingOpen = open.entries !== undefined && open.entries.length === 0;
  const needsDone = isChecklist && !isSearching && (isDoneShown || nothingOpen);
  const done = useEntryListing(needsDone ? { listId: selected.id, done: true } : null, listsById, options);
  const selectedId = selected?.id ?? null;

  const toggleDone = useCallback(() => setDoneShownFor((shown) => (shown === selectedId ? null : selectedId)), [selectedId]);
  const { retry: retrySearch } = search;
  const { retry: retryOpen } = open;
  const { retry: retryDone } = done;
  const refresh = useCallback((): Promise<unknown> => {
    // A listing with nothing to load (no list chosen yet, or the lists failed) has nothing to refetch.
    if (isSearching) return retrySearch();
    if (!hasOpenListing) return Promise.resolve();
    return Promise.all([retryOpen(), needsDone ? retryDone() : undefined]);
  }, [isSearching, hasOpenListing, needsDone, retrySearch, retryOpen, retryDone]);

  return { search, open, done, isDoneShown, toggleDone, refresh };
}
