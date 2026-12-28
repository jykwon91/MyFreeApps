import { SectionError, StaleDataBanner } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import type { ListingFrame } from "../../types/ListingFrame";
import type { ListsListings } from "../../types/ListsListings";
import ListPanel from "./ListPanel";
import ListsSkeleton from "./ListsSkeleton";
import ListTabs from "./ListTabs";
import SearchResults from "./SearchResults";

interface ListsBodyProps {
  /** In sort order, as GET /lists returns them; undefined until loaded. */
  lists: readonly QuickList[] | undefined;
  /** In tab order. */
  tabs: readonly QuickList[];
  selected: QuickList | undefined;
  query: string;
  listings: ListsListings;
  frame: ListingFrame;
  isLoading: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  onSelect: (listId: string) => void;
}

/** Everything under the search field: the skeleton, the load error, search results, or the segments and a list. */
export default function ListsBody({ lists, tabs, selected, query, listings, frame, isLoading, isError, isRetrying, onRetry, onSelect }: ListsBodyProps) {
  if (lists === undefined) {
    if (isLoading || !isError) return <ListsSkeleton />;
    return <SectionError isRetrying={isRetrying} message={LISTS_COPY.loadFailed} onRetry={onRetry} retryLabel={LISTS_COPY.tryAgain} />;
  }
  const stale = <StaleDataBanner isShown={isError} message={LISTS_COPY.staleLists} />;
  if (query !== "") {
    return (
      <>
        {stale}
        <SearchResults frame={frame} listing={listings.search} query={query} />
      </>
    );
  }
  if (selected === undefined) return stale;
  return (
    <>
      {stale}
      <ListTabs onSelect={onSelect} selectedId={selected.id} tabs={tabs} />
      <ListPanel frame={frame} list={selected} listings={listings} />
    </>
  );
}
