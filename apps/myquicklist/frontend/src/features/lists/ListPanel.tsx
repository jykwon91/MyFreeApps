import { useNavigate } from "react-router-dom";
import { EmptyState } from "@platform/ui";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import EntriesView from "@/features/entries/EntriesView";
import { useEntryListing } from "@/hooks/useEntryListing";
import { SKELETON_ROW_COUNT } from "@/constants/listTabs";
import DoneEntries from "./DoneEntries";
import EntriesFooter from "./EntriesFooter";

interface ListPanelProps {
  list: QuickList;
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  announce: (text: string) => void;
}

/** One list's notes, newest first. A checklist shows its open notes, with the done ones behind "Show done". */
export default function ListPanel({ list, lists, listsById, announce }: ListPanelProps) {
  const navigate = useNavigate();
  const isChecklist = list.kind === LIST_KIND.CHECKLIST;
  const args = isChecklist ? { listId: list.id, done: false } : { listId: list.id };
  const listing = useEntryListing(args, listsById, announce);
  const empty = list.is_system ? (
    <EmptyState heading={LISTS_COPY.allSortedHeading} body={LISTS_COPY.allSortedBody} />
  ) : (
    <EmptyState
      heading={LISTS_COPY.emptyHeading}
      body={LISTS_COPY.emptyBody}
      action={{ label: LISTS_COPY.emptyAction, onClick: () => navigate("/") }}
    />
  );
  return (
    <div className="space-y-2">
      <EntriesView
        entries={listing.entries}
        lists={lists}
        listsById={listsById}
        stalledIds={listing.stalledIds}
        label={list.name}
        isLoading={listing.isLoading}
        isError={listing.isError}
        isRetrying={listing.isRetrying}
        onRetry={listing.retry}
        loadingLabel={LISTS_COPY.loadingNotes}
        loadFailedMessage={LISTS_COPY.notesLoadFailed}
        skeletonRows={SKELETON_ROW_COUNT}
        empty={empty}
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
      {isChecklist ? <DoneEntries list={list} lists={lists} listsById={listsById} announce={announce} /> : null}
    </div>
  );
}
