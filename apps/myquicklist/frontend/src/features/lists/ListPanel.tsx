import { useState } from "react";
import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { usePageEntryListing } from "@/hooks/usePageEntryListing";
import { LIST_EMPTY_KIND } from "@myquicklist/api-client/constants/listEmptyKind";
import { SKELETON_ROW_COUNT } from "@/constants/listTabs";
import { listEmptyKind } from "@myquicklist/api-client/utils/listEmptyKind";
import DoneEntries from "./DoneEntries";
import EntryListingView from "./EntryListingView";
import ListEmptyState from "./ListEmptyState";

interface ListPanelProps {
  list: QuickList;
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
}

/**
 * One list's notes, newest first. A checklist shows its open notes, with the
 * done ones behind "Show done"; a checklist with nothing open but some done
 * says "All done" with a Show done button (its done notes are looked up to
 * tell the two apart).
 */
export default function ListPanel({ list, lists, listsById }: ListPanelProps) {
  const [showDone, setShowDone] = useState(false);
  const isChecklist = list.kind === LIST_KIND.CHECKLIST;
  const listing = usePageEntryListing(isChecklist ? { listId: list.id, done: false } : { listId: list.id }, listsById);
  const nothingOpen = listing.entries !== undefined && listing.entries.length === 0;
  const needsDone = isChecklist && (showDone || nothingOpen);
  const doneListing = usePageEntryListing(needsDone ? { listId: list.id, done: true } : null, listsById);
  const emptyKind = listEmptyKind(list, doneListing.shownCount > 0);
  const waitingForDone = isChecklist && nothingOpen && doneListing.isLoading;
  // "All done" carries its own Show done button; the toggle comes back once they're shown.
  const toggleInEmptyState = nothingOpen && !showDone && emptyKind === LIST_EMPTY_KIND.ALL_DONE;
  return (
    <div className="space-y-2">
      <EntryListingView
        listing={listing}
        lists={lists}
        listsById={listsById}
        label={list.name}
        skeletonRows={SKELETON_ROW_COUNT}
        empty={waitingForDone ? null : <ListEmptyState kind={emptyKind} onShowDone={() => setShowDone(true)} />}
        removesOnMove
      />
      {isChecklist && !toggleInEmptyState ? (
        <DoneEntries
          open={showDone}
          onToggle={() => setShowDone((open) => !open)}
          listing={doneListing}
          lists={lists}
          listsById={listsById}
        />
      ) : null}
    </div>
  );
}

