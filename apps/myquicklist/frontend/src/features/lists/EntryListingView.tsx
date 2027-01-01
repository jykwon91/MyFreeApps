import type { ReactNode } from "react";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import EntriesView from "@/features/entries/EntriesView";
import type { EntryListing } from "@myquicklist/api-client/types/entry/entry-listing";
import EntriesFooter from "./EntriesFooter";

interface EntryListingViewProps {
  listing: EntryListing;
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  label: string;
  skeletonRows: number;
  empty: ReactNode;
  removesOnMove: boolean;
}

/** A paged listing of notes (useEntryListing) in all its states, with "Load more" under it. */
export default function EntryListingView({
  listing,
  lists,
  listsById,
  label,
  skeletonRows,
  empty,
  removesOnMove,
}: EntryListingViewProps) {
  return (
    <EntriesView
      entries={listing.entries}
      lists={lists}
      listsById={listsById}
      stalledIds={listing.stalledIds}
      label={label}
      isLoading={listing.isLoading}
      isError={listing.isError}
      isRetrying={listing.isRetrying}
      onRetry={listing.retry}
      loadingLabel={LISTS_COPY.loadingNotes}
      loadFailedMessage={LISTS_COPY.notesLoadFailed}
      skeletonRows={skeletonRows}
      empty={empty}
      removesOnMove={removesOnMove}
      footer={
        <EntriesFooter
          shown={listing.shownCount}
          hasNextPage={listing.hasNextPage}
          isLoading={listing.isFetchingNextPage}
          isError={listing.isNextPageError}
          onLoadMore={listing.loadMore}
        />
      }
    />
  );
}
