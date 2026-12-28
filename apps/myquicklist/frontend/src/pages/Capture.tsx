import { useMemo } from "react";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { useGetRecentEntriesQuery } from "@myquicklist/api-client/store/entriesApi";
import { useGetListsQuery } from "@myquicklist/api-client/store/listsApi";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { listsById } from "@myquicklist/api-client/utils/listsById";
import LiveRegion from "@/components/LiveRegion";
import CaptureBox from "@/features/capture/CaptureBox";
import RecentEntries from "@/features/capture/RecentEntries";
import { useCaptureEntry } from "@/hooks/useCaptureEntry";
import { useLiveAnnouncer } from "@/hooks/useLiveAnnouncer";
import { usePollPendingEntries } from "@/hooks/usePollPendingEntries";
import { useSortAnnouncements } from "@/hooks/useSortAnnouncements";

const NO_ENTRIES: readonly Entry[] = [];
const NO_LISTS: readonly QuickList[] = [];

/** The landing page: jot a note, see it filed. */
export default function Capture() {
  const listsQuery = useGetListsQuery();
  const recentQuery = useGetRecentEntriesQuery();
  const { save, isSaving } = useCaptureEntry();
  const { message, announce } = useLiveAnnouncer();
  const lists = listsQuery.data ?? NO_LISTS;
  const byId = useMemo(() => listsById(lists), [lists]);
  const entries = recentQuery.data?.items ?? NO_ENTRIES;
  const refetchRecent = recentQuery.refetch;
  const stalledIds = usePollPendingEntries(entries, refetchRecent);
  useSortAnnouncements(entries, byId, announce);

  function retry() {
    void listsQuery.refetch();
    void recentQuery.refetch();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{CAPTURE_COPY.heading}</h1>
      <CaptureBox save={save} isSaving={isSaving} onSaved={() => announce(CAPTURE_COPY.saved)} />
      <RecentEntries
        entries={recentQuery.data?.items}
        lists={lists}
        listsById={byId}
        stalledIds={stalledIds}
        isLoading={recentQuery.isLoading || listsQuery.isLoading}
        isError={recentQuery.isError}
        isRetrying={recentQuery.isFetching}
        onRetry={retry}
      />
      <LiveRegion message={message} />
    </div>
  );
}
