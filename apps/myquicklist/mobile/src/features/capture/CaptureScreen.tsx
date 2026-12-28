import { HeaderKeyboardAvoidingView, useMotion, useRefresh, useToast } from "@platform/mobile";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { RECENT_ENTRIES_LIMIT } from "@myquicklist/api-client/constants/entryLimits";
import { useCaptureEntry } from "@myquicklist/api-client/hooks/useCaptureEntry";
import { usePollPendingEntries } from "@myquicklist/api-client/hooks/usePollPendingEntries";
import { useSortAnnouncements } from "@myquicklist/api-client/hooks/useSortAnnouncements";
import { useGetRecentEntriesQuery, useLazyPeekEntriesQuery } from "@myquicklist/api-client/store/entriesApi";
import { useGetListsQuery } from "@myquicklist/api-client/store/listsApi";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { listsById } from "@myquicklist/api-client/utils/listsById";
import { useCallback, useMemo, useRef } from "react";
import { useActiveScreen } from "../../hooks/useActiveScreen";
import { useAnnouncer } from "../../hooks/useAnnouncer";
import { useDeferredDelete } from "../../hooks/useDeferredDelete";
import { useKeyboardOnShow } from "../../hooks/useKeyboardOnShow";
import type { EntryRowContext } from "../../types/EntryRowContext";
import type { ScrollViewRef } from "../../types/ScrollViewRef";
import type { TextInputRef } from "../../types/TextInputRef";
import { errorHaptic, successHaptic } from "../../utils/haptics";
import { newClientId } from "../../utils/newClientId";
import { recentLoadFailedMessage } from "../../utils/recentLoadFailedMessage";
import CaptureComposer from "./CaptureComposer";
import RecentEntries from "./RecentEntries";

const NO_ENTRIES: readonly Entry[] = [];
const NO_LISTS: readonly QuickList[] = [];
const RECENT_LISTING = { listing: {}, limit: RECENT_ENTRIES_LIMIT };

/**
 * The first tab: jot a note, see it filed. The keyboard opens whenever the
 * tab shows. The chips need the lists, so if those don't load it says so
 * (with Try again) instead of showing every note as Unsorted. While a note
 * is being sorted, and the tab and app are showing, it looks again every 2 s.
 */
export default function CaptureScreen() {
  const listsQuery = useGetListsQuery();
  const recentQuery = useGetRecentEntriesQuery();
  const [peek] = useLazyPeekEntriesQuery();
  const { save, isSaving } = useCaptureEntry(newClientId);
  const { showToast } = useToast();
  const { isAnimated } = useMotion();
  const isActive = useActiveScreen();
  const announce = useAnnouncer(isActive);
  const fieldRef = useRef<TextInputRef>(null);
  const scrollRef = useRef<ScrollViewRef>(null);
  useKeyboardOnShow(fieldRef);

  const lists = listsQuery.data ?? NO_LISTS;
  const byId = useMemo(() => listsById(lists), [lists]);
  const entries = recentQuery.data?.items ?? NO_ENTRIES;
  const poll = useCallback(() => void peek(RECENT_LISTING), [peek]);
  const stalledIds = usePollPendingEntries(entries, poll, isActive);
  useSortAnnouncements(entries, byId, announce);
  const { hiddenIds, requestDelete } = useDeferredDelete();
  const context: EntryRowContext = useMemo(
    () => ({ lists, listsById: byId, stalledIds, requestDelete }),
    [lists, byId, stalledIds, requestDelete],
  );

  const { refetch: refetchLists } = listsQuery;
  const { refetch: refetchRecent } = recentQuery;
  const reload = useCallback(() => Promise.all([refetchLists(), refetchRecent()]), [refetchLists, refetchRecent]);
  const { refreshControl } = useRefresh(reload, [listsQuery.error, recentQuery.error]);

  const saveNote = useCallback(
    async (text: string): Promise<boolean> => {
      const saved = await save(text);
      if (saved) {
        successHaptic();
        announce(CAPTURE_COPY.saved);
        scrollRef.current?.scrollTo({ y: 0, animated: isAnimated });
      } else if (text.trim() !== "") {
        errorHaptic();
        showToast(CAPTURE_COPY.saveFailed, "error");
      }
      return saved;
    },
    [save, announce, isAnimated, showToast],
  );

  const listsFailed = listsQuery.data === undefined && listsQuery.isError;
  // The chips need the lists: until they load (or if they don't) the rows wait.
  const loaded = listsQuery.data === undefined ? undefined : recentQuery.data?.items;
  const shown = useMemo(() => loaded?.filter((entry) => !hiddenIds.has(entry.id)), [loaded, hiddenIds]);

  return (
    <HeaderKeyboardAvoidingView>
      <RecentEntries
        context={context}
        entries={shown}
        isLoading={recentQuery.isLoading || listsQuery.isLoading}
        isRetrying={recentQuery.isFetching || listsQuery.isFetching}
        loadFailedMessage={recentLoadFailedMessage(listsFailed, recentQuery.isError)}
        onRetry={() => void reload()}
        refreshControl={refreshControl}
        scrollRef={scrollRef}
      />
      <CaptureComposer fieldRef={fieldRef} isSaving={isSaving} save={saveNote} />
    </HeaderKeyboardAvoidingView>
  );
}
