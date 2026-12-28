import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import EntriesView from "@/features/entries/EntriesView";
import { useEntryListing } from "@/hooks/useEntryListing";
import { SKELETON_ROW_COUNT } from "@/constants/listTabs";
import EntriesFooter from "./EntriesFooter";

const HEADING_ID = "search-results-heading";

interface SearchResultsProps {
  query: string;
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  announce: (text: string) => void;
}

/** Notes on any list whose words contain the search; each row's chip names its list. */
export default function SearchResults({ query, lists, listsById, announce }: SearchResultsProps) {
  const listing = useEntryListing({ q: query }, listsById, announce);
  return (
    <section aria-labelledby={HEADING_ID} className="space-y-2">
      <h2 id={HEADING_ID} className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {LISTS_COPY.resultsHeading}
      </h2>
      <EntriesView
        entries={listing.entries}
        lists={lists}
        listsById={listsById}
        stalledIds={listing.stalledIds}
        label={LISTS_COPY.resultsHeading}
        isLoading={listing.isLoading}
        isError={listing.isError}
        isRetrying={listing.isRetrying}
        onRetry={listing.retry}
        loadingLabel={LISTS_COPY.loadingNotes}
        loadFailedMessage={LISTS_COPY.notesLoadFailed}
        skeletonRows={SKELETON_ROW_COUNT}
        empty={<p className="py-4 text-sm text-muted-foreground">{LISTS_COPY.noResults(query)}</p>}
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
    </section>
  );
}
