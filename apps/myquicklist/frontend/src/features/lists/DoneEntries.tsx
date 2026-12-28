import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import type { EntryListing } from "@myquicklist/api-client/types/entry/entry-listing";
import EntryListingView from "./EntryListingView";

const SKELETON_ROWS = 3;

interface DoneEntriesProps {
  open: boolean;
  onToggle: () => void;
  listing: EntryListing;
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
}

/** A checklist's done notes behind "Show done". */
export default function DoneEntries({ open, onToggle, listing, lists, listsById }: DoneEntriesProps) {
  return (
    <section className="space-y-2 pt-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="min-h-[44px] rounded px-1 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {open ? LISTS_COPY.hideDone : LISTS_COPY.showDone}
      </button>
      {open ? (
        <EntryListingView
          listing={listing}
          lists={lists}
          listsById={listsById}
          label={LISTS_COPY.doneHeading}
          skeletonRows={SKELETON_ROWS}
          empty={<p className="py-2 text-sm text-muted-foreground">{LISTS_COPY.noneDone}</p>}
          removesOnMove
        />
      ) : null}
    </section>
  );
}
