import { LoadMoreFooter, SectionError, StaleDataBanner, useTheme } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { ENTRIES_LOAD_MORE_MESSAGES } from "@myquicklist/api-client/constants/entriesLoadMoreCopy";
import type { EntryListing } from "@myquicklist/api-client/types/entry/entry-listing";
import { useMemo, type ReactNode } from "react";
import { View } from "react-native";
import { SKELETON_ROWS } from "../../constants/entryRow";
import type { ListingFrame } from "../../types/ListingFrame";
import EntryRows from "../entries/EntryRows";
import EntryRowsSkeleton from "../entries/EntryRowsSkeleton";

interface EntryListingViewProps {
  listing: EntryListing;
  frame: ListingFrame;
  /** Shown when it loaded with nothing in it; null shows the skeleton instead (still deciding what's empty). */
  empty: ReactNode;
  testID: string;
}

/** A paged listing of notes in all its states: skeleton, failure with Try again, stale note, rows, empty, and Load more. */
export default function EntryListingView({ listing, frame, empty, testID }: EntryListingViewProps) {
  const { spacing } = useTheme();
  const { entries } = listing;
  const { hiddenIds } = frame;
  const shown = useMemo(() => entries?.filter((entry) => !hiddenIds.has(entry.id)), [entries, hiddenIds]);
  if (shown === undefined) {
    if (listing.isError) {
      return <SectionError isRetrying={listing.isRetrying} message={LISTS_COPY.notesLoadFailed} onRetry={listing.retry} retryLabel={LISTS_COPY.tryAgain} />;
    }
    return <EntryRowsSkeleton rows={SKELETON_ROWS} />;
  }
  if (shown.length === 0) return empty === null ? <EntryRowsSkeleton rows={SKELETON_ROWS} /> : <View>{empty}</View>;
  return (
    <View style={{ gap: spacing.sm }}>
      <StaleDataBanner isShown={listing.isError} message={LISTS_COPY.staleNotes} variant="note" />
      <EntryRows context={frame.rows} entries={shown} testID={testID} />
      {listing.hasNextPage ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <LoadMoreFooter
            isError={listing.isNextPageError}
            isLoading={listing.isFetchingNextPage}
            messages={ENTRIES_LOAD_MORE_MESSAGES}
            onLoadMore={listing.loadMore}
            shown={listing.shownCount}
            total={listing.shownCount}
          />
        </View>
      ) : null}
    </View>
  );
}
