import { StaleDataBanner, TabPanel } from "@platform/ui";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { LISTS_TABS_ID_PREFIX } from "@/constants/listTabs";
import ListPanel from "./ListPanel";
import ListTabs from "./ListTabs";
import ListsLoadError from "./ListsLoadError";
import ListsSkeleton from "./ListsSkeleton";
import SearchResults from "./SearchResults";

interface ListsContentProps {
  /** In sort order, as GET /lists returns them (the move menu's order). */
  lists: readonly QuickList[] | undefined;
  /** In tab order. */
  tabs: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  selected: QuickList | undefined;
  query: string;
  isLoading: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  onSelect: (listId: string) => void;
}

/** Everything under the search box: the skeleton, the load error, search results, or the tabs and a list. */
export default function ListsContent({
  lists,
  tabs,
  listsById,
  selected,
  query,
  isLoading,
  isError,
  isRetrying,
  onRetry,
  onSelect,
}: ListsContentProps) {
  if (isLoading) return <ListsSkeleton />;
  if (lists === undefined) return <ListsLoadError isRetrying={isRetrying} onRetry={onRetry} />;
  const stale = isError ? (
    <StaleDataBanner message={LISTS_COPY.staleLists} onRetry={onRetry} retryLabel={LISTS_COPY.tryAgain} />
  ) : null;
  if (query !== "") {
    return (
      <div className="space-y-2">
        {stale}
        <SearchResults query={query} lists={lists} listsById={listsById} />
      </div>
    );
  }
  if (selected === undefined) return stale;
  return (
    <div className="space-y-2">
      {stale}
      <ListTabs tabs={tabs} selectedId={selected.id} onSelect={onSelect} />
      <TabPanel idPrefix={LISTS_TABS_ID_PREFIX} value={selected.id}>
        <ListPanel key={selected.id} list={selected} lists={lists} listsById={listsById} />
      </TabPanel>
    </div>
  );
}
