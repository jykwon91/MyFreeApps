import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { usePageEntryListing } from "@/hooks/usePageEntryListing";
import { SKELETON_ROW_COUNT } from "@/constants/listTabs";
import EntryListingView from "./EntryListingView";

const HEADING_ID = "search-results-heading";

interface SearchResultsProps {
  query: string;
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
}

/** Notes on any list whose words contain the search; each row's chip names its list. */
export default function SearchResults({ query, lists, listsById }: SearchResultsProps) {
  const listing = usePageEntryListing({ q: query }, listsById);
  return (
    <section aria-labelledby={HEADING_ID} className="space-y-2">
      <h2 id={HEADING_ID} className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {LISTS_COPY.resultsHeading}
      </h2>
      <EntryListingView
        listing={listing}
        lists={lists}
        listsById={listsById}
        label={LISTS_COPY.resultsHeading}
        skeletonRows={SKELETON_ROW_COUNT}
        empty={<p className="py-4 text-sm text-muted-foreground">{LISTS_COPY.noResults(query)}</p>}
        removesOnMove={false}
      />
    </section>
  );
}
