import { useEntryListing } from "@myquicklist/api-client/hooks/useEntryListing";
import type { EntryListing } from "@myquicklist/api-client/types/entry/entry-listing";
import type { ListEntriesArgs } from "@myquicklist/api-client/types/entry/list-entries-args";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { useDocumentVisible } from "./useDocumentVisible";
import { useEntryFeedback } from "./useEntryFeedback";

/** useEntryListing on a web page: it speaks through the page's live region and polls only while the tab shows. */
export function usePageEntryListing(args: ListEntriesArgs | null, listsById: ReadonlyMap<string, QuickList>): EntryListing {
  const { announce } = useEntryFeedback();
  return useEntryListing(args, listsById, { announce, isActive: useDocumentVisible() });
}
