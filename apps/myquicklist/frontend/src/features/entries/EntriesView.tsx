import { useState, type ReactNode } from "react";
import { AlertBox, LoadingButton, LoadingRegion, StaleDataBanner } from "@platform/ui";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import DeleteEntryDialog from "./DeleteEntryDialog";
import EntryList from "./EntryList";
import EntryRowsSkeleton from "./EntryRowsSkeleton";

interface EntriesViewProps {
  entries: readonly Entry[] | undefined;
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  stalledIds: ReadonlySet<string>;
  /** The list's accessible name. */
  label: string;
  isLoading: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  loadingLabel: string;
  loadFailedMessage: string;
  skeletonRows: number;
  empty: ReactNode;
  footer?: ReactNode;
  /** Moving a note to another list takes it off this listing (a list's own tab). */
  removesOnMove: boolean;
}

/**
 * A listing of notes in each of its states: a skeleton shaped like the rows,
 * an error with "Try again" when nothing loaded, a banner over the old rows
 * when a refresh failed, the empty state, or the rows. The delete dialog
 * lives here, so it outlasts the last row.
 */
export default function EntriesView({
  entries,
  lists,
  listsById,
  stalledIds,
  label,
  isLoading,
  isError,
  isRetrying,
  onRetry,
  loadingLabel,
  loadFailedMessage,
  skeletonRows,
  empty,
  footer,
  removesOnMove,
}: EntriesViewProps) {
  const [deleting, setDeleting] = useState<Entry | null>(null);
  if (isLoading) {
    return (
      <LoadingRegion label={loadingLabel}>
        <EntryRowsSkeleton rows={skeletonRows} />
      </LoadingRegion>
    );
  }
  if (entries === undefined) {
    return (
      <AlertBox variant="error" className="space-y-2">
        <p>{loadFailedMessage}</p>
        <LoadingButton variant="secondary" isLoading={isRetrying} onClick={onRetry} className="min-h-[44px]">
          {LISTS_COPY.tryAgain}
        </LoadingButton>
      </AlertBox>
    );
  }
  return (
    <div className="space-y-2">
      {isError ? (
        <StaleDataBanner message={LISTS_COPY.staleNotes} onRetry={onRetry} retryLabel={LISTS_COPY.tryAgain} />
      ) : null}
      {entries.length === 0 ? (
        empty
      ) : (
        <EntryList
          entries={entries}
          lists={lists}
          listsById={listsById}
          stalledIds={stalledIds}
          label={label}
          removesOnMove={removesOnMove}
          onDeleteRequest={setDeleting}
        />
      )}
      {footer}
      <DeleteEntryDialog entry={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
