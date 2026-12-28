import { EmptyState } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { EntryListing } from "@myquicklist/api-client/types/entry/entry-listing";
import { TEST_IDS } from "../../constants/testIds";
import type { ListingFrame } from "../../types/ListingFrame";
import EntryListingView from "./EntryListingView";

interface SearchResultsProps {
  query: string;
  listing: EntryListing;
  frame: ListingFrame;
}

/** Notes on any list whose words contain the search; each row's chip names its list. */
export default function SearchResults({ query, listing, frame }: SearchResultsProps) {
  return (
    <EntryListingView
      empty={<EmptyState body={LISTS_COPY.noResults(query)} heading={LISTS_COPY.resultsHeading} />}
      frame={frame}
      listing={listing}
      testID={TEST_IDS.searchResults}
    />
  );
}
