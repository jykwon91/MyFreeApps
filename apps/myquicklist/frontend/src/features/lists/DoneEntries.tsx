import { useState } from "react";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import EntriesView from "@/features/entries/EntriesView";
import { useEntryListing } from "@/hooks/useEntryListing";
import EntriesFooter from "./EntriesFooter";

const SKELETON_ROWS = 3;

interface DoneEntriesProps {
  list: QuickList;
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  announce: (text: string) => void;
}

/** A checklist's done notes, loaded only once "Show done" is pressed. */
export default function DoneEntries({ list, lists, listsById, announce }: DoneEntriesProps) {
  const [open, setOpen] = useState(false);
  const listing = useEntryListing(open ? { listId: list.id, done: true } : null, listsById, announce);
  return (
    <section className="space-y-2 pt-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((shown) => !shown)}
        className="min-h-[44px] rounded px-1 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {open ? LISTS_COPY.hideDone : LISTS_COPY.showDone}
      </button>
      {open ? (
        <EntriesView
          entries={listing.entries}
          lists={lists}
          listsById={listsById}
          stalledIds={listing.stalledIds}
          label={LISTS_COPY.doneHeading}
          isLoading={listing.isLoading}
          isError={listing.isError}
          isRetrying={listing.isRetrying}
          onRetry={listing.retry}
          loadingLabel={LISTS_COPY.loadingNotes}
          loadFailedMessage={LISTS_COPY.notesLoadFailed}
          skeletonRows={SKELETON_ROWS}
          empty={<p className="py-2 text-sm text-muted-foreground">{LISTS_COPY.noneDone}</p>}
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
      ) : null}
    </section>
  );
}
