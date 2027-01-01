import { EmptyState, LoadMoreFooter, SectionError, useTheme } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { ENTRIES_LOAD_MORE_MESSAGES } from "@myquicklist/api-client/constants/entriesLoadMoreCopy";
import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { listEmptyKind } from "@myquicklist/api-client/utils/listEmptyKind";
import { Text, View } from "react-native";
import { SKELETON_ROWS } from "../../constants/entryRow";
import { LIST_SECTION } from "../../constants/listSection";
import type { ListingSection } from "../../types/ListingSection";
import type { ListsListings } from "../../types/ListsListings";
import EntryRowsSkeleton from "../entries/EntryRowsSkeleton";
import ListEmptyState from "./ListEmptyState";

interface ListingSectionFooterProps {
  section: ListingSection;
  list: QuickList | undefined;
  query: string;
  listings: ListsListings;
}

/** Under a section's rows: its skeleton while loading, its failure with Try again, what it says when empty, or Load more. */
export default function ListingSectionFooter({ section, list, query, listings }: ListingSectionFooterProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { listing } = section;
  if (!section.isExpanded) return null;
  if (listing.entries === undefined) {
    if (listing.isError) {
      return (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <SectionError isRetrying={listing.isRetrying} message={LISTS_COPY.notesLoadFailed} onRetry={listing.retry} retryLabel={LISTS_COPY.tryAgain} />
        </View>
      );
    }
    return <EntryRowsSkeleton rows={SKELETON_ROWS} />;
  }
  if (section.data.length === 0) {
    if (section.key === LIST_SECTION.SEARCH) return <EmptyState body={LISTS_COPY.noResults(query)} heading={LISTS_COPY.resultsHeading} />;
    if (section.key === LIST_SECTION.DONE) {
      return <Text style={{ paddingHorizontal: spacing.lg, fontSize: fontSize.sm, color: colors.mutedForeground }}>{LISTS_COPY.noneDone}</Text>;
    }
    if (list === undefined) return null;
    // A checklist with nothing open waits on its done notes to tell "All done" from "Nothing here yet".
    if (list.kind === LIST_KIND.CHECKLIST && listings.done.isLoading) return <EntryRowsSkeleton rows={SKELETON_ROWS} />;
    return <ListEmptyState kind={listEmptyKind(list, listings.done.shownCount > 0)} onShowDone={listings.toggleDone} />;
  }
  if (!listing.hasNextPage) return null;
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
      <LoadMoreFooter
        isError={listing.isNextPageError}
        isLoading={listing.isFetchingNextPage}
        messages={ENTRIES_LOAD_MORE_MESSAGES}
        onLoadMore={listing.loadMore}
        shown={listing.shownCount}
        // GET /entries has no total; its messages count only what's on screen.
        total={listing.shownCount}
      />
    </View>
  );
}
