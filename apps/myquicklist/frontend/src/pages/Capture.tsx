import { useCallback, useMemo, useRef } from "react";
import { CAPTURE_COPY, LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { RECENT_ENTRIES_LIMIT } from "@myquicklist/api-client/constants/entryLimits";
import { useGetRecentEntriesQuery, useLazyPeekEntriesQuery } from "@myquicklist/api-client/store/entriesApi";
import { useGetListsQuery } from "@myquicklist/api-client/store/listsApi";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { usePollPendingEntries } from "@myquicklist/api-client/hooks/usePollPendingEntries";
import { useSortAnnouncements } from "@myquicklist/api-client/hooks/useSortAnnouncements";
import { listsById } from "@myquicklist/api-client/utils/listsById";
import LiveRegion from "@/components/LiveRegion";
import CaptureBox from "@/features/capture/CaptureBox";
import RecentEntries from "@/features/capture/RecentEntries";
import { EntryFeedbackContext } from "@/features/entries/EntryFeedbackContext";
import { useFocusAfterRemoval } from "@/hooks/useFocusAfterRemoval";
import { useDocumentVisible } from "@/hooks/useDocumentVisible";
import { useLiveAnnouncer } from "@/hooks/useLiveAnnouncer";
import { usePageCaptureEntry } from "@/hooks/usePageCaptureEntry";

const NO_ENTRIES: readonly Entry[] = [];
const NO_LISTS: readonly QuickList[] = [];
const RECENT_LISTING = { listing: {}, limit: RECENT_ENTRIES_LIMIT };

/**
 * The landing page: jot a note, see it filed. The chips need the lists, so
 * if those don't load the page says so (with Try again) instead of showing
 * every note as Unsorted. Focus falls back to the note box.
 */
export default function Capture() {
  const listsQuery = useGetListsQuery();
  const recentQuery = useGetRecentEntriesQuery();
  const [peek] = useLazyPeekEntriesQuery();
  const { save, isSaving } = usePageCaptureEntry();
  const { message, announce } = useLiveAnnouncer();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const watchForRemoval = useFocusAfterRemoval(fieldRef);
  const feedback = useMemo(
    () => ({ announce, fallbackFocusRef: fieldRef, watchForRemoval }),
    [announce, watchForRemoval],
  );
  const lists = listsQuery.data ?? NO_LISTS;
  const byId = useMemo(() => listsById(lists), [lists]);
  const entries = recentQuery.data?.items ?? NO_ENTRIES;
  const poll = useCallback(() => void peek(RECENT_LISTING), [peek]);
  const stalledIds = usePollPendingEntries(entries, poll, useDocumentVisible());
  useSortAnnouncements(entries, byId, announce);
  const listsFailed = listsQuery.data === undefined && listsQuery.isError;
  const shown = listsFailed ? undefined : recentQuery.data?.items;
  const loadFailedMessage = listsFailed ? LISTS_COPY.loadFailed : CAPTURE_COPY.recentLoadFailed;

  function retry() {
    void listsQuery.refetch();
    void recentQuery.refetch();
  }

  return (
    <EntryFeedbackContext.Provider value={feedback}>
      <div className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
        <h1 className="text-2xl font-semibold">{CAPTURE_COPY.heading}</h1>
        <CaptureBox fieldRef={fieldRef} save={save} isSaving={isSaving} onSaved={() => announce(CAPTURE_COPY.saved)} />
        <RecentEntries
          entries={shown}
          lists={lists}
          listsById={byId}
          stalledIds={stalledIds}
          isLoading={recentQuery.isLoading || listsQuery.isLoading}
          isError={recentQuery.isError}
          isRetrying={recentQuery.isFetching || listsQuery.isFetching}
          onRetry={retry}
          loadFailedMessage={loadFailedMessage}
        />
        <LiveRegion message={message} />
      </div>
    </EntryFeedbackContext.Provider>
  );
}
