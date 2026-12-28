import { HeaderKeyboardAvoidingView, useMotion, useRefresh, useToast, useToastBottomInset } from "@platform/mobile";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { RECENT_ENTRIES_LIMIT } from "@myquicklist/api-client/constants/entryLimits";
import { useCaptureEntry } from "@myquicklist/api-client/hooks/useCaptureEntry";
import { usePollPendingEntries } from "@myquicklist/api-client/hooks/usePollPendingEntries";
import { useSortAnnouncements } from "@myquicklist/api-client/hooks/useSortAnnouncements";
import { useGetRecentEntriesQuery, useLazyPeekEntriesQuery } from "@myquicklist/api-client/store/entriesApi";
import { useGetListsQuery } from "@myquicklist/api-client/store/listsApi";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { isSortPending } from "@myquicklist/api-client/utils/isSortPending";
import { listsById } from "@myquicklist/api-client/utils/listsById";
import { useCallback, useMemo, useRef, useState } from "react";
import { useActiveScreen } from "../../hooks/useActiveScreen";
import { useAnnouncer } from "../../hooks/useAnnouncer";
import { useDeferredDelete } from "../../hooks/useDeferredDelete";
import { useEntryActions } from "../../hooks/useEntryActions";
import { useEntrySheet } from "../../hooks/useEntrySheet";
import { useKeyboardOnShow } from "../../hooks/useKeyboardOnShow";
import type { EntryListRef } from "../../types/EntryListRef";
import type { EntryRowContext } from "../../types/EntryRowContext";
import type { TextInputRef } from "../../types/TextInputRef";
import { errorHaptic, successHaptic } from "../../utils/haptics";
import { newClientId } from "../../utils/newClientId";
import { recentLoadFailedMessage } from "../../utils/recentLoadFailedMessage";
import { restoreDraft } from "../../utils/restoreDraft";
import EntrySheets from "../entries/EntrySheets";
import CaptureComposer from "./CaptureComposer";
import RecentEntries from "./RecentEntries";

const NO_ENTRIES: readonly Entry[] = [];
const NO_LISTS: readonly QuickList[] = [];
const RECENT_LISTING = { listing: {}, limit: RECENT_ENTRIES_LIMIT };

/**
 * The first tab: jot a note, see it filed. The keyboard opens whenever the
 * tab shows and comes back after a sheet. Save clears the box at once (the
 * note's row shows straight away), so the next note can go while the last
 * is still sending; one that fails comes back into the box with a toast.
 * The chips need the lists, so if those don't load it says so (with Try
 * again) instead of showing every note as Unsorted. While a note is being
 * sorted, and the tab and app are showing, it looks again every 2 s.
 */
export default function CaptureScreen() {
  const listsQuery = useGetListsQuery();
  const recentQuery = useGetRecentEntriesQuery();
  const [peek] = useLazyPeekEntriesQuery();
  const { save } = useCaptureEntry(newClientId);
  const { showToast } = useToast();
  const { isAnimated } = useMotion();
  const isActive = useActiveScreen();
  const announce = useAnnouncer(isActive);
  const fieldRef = useRef<TextInputRef>(null);
  const listRef = useRef<EntryListRef>(null);
  const [draft, setDraft] = useState("");
  const [composerHeight, setComposerHeight] = useState(0);
  useKeyboardOnShow(fieldRef);
  useToastBottomInset(composerHeight, isActive);

  const lists = listsQuery.data ?? NO_LISTS;
  const byId = useMemo(() => listsById(lists), [lists]);
  const entries = recentQuery.data?.items ?? NO_ENTRIES;
  const poll = useCallback(() => void peek(RECENT_LISTING), [peek]);
  const stalledIds = usePollPendingEntries(entries, poll, isActive);
  useSortAnnouncements(entries, byId, announce);
  const { hiddenIds, requestDelete } = useDeferredDelete();
  const actions = useEntryActions(byId);
  const sheet = useEntrySheet();
  const context: EntryRowContext = useMemo(
    () => ({ lists, listsById: byId, stalledIds, actions, requestDelete, openSheet: sheet.open }),
    [lists, byId, stalledIds, actions, requestDelete, sheet.open],
  );

  const { refetch: refetchLists } = listsQuery;
  const { refetch: refetchRecent } = recentQuery;
  const reload = useCallback(() => Promise.all([refetchLists(), refetchRecent()]), [refetchLists, refetchRecent]);
  const { refreshControl } = useRefresh(reload, [listsQuery.error, recentQuery.error]);
  const refocus = useCallback(() => fieldRef.current?.focus(), []);

  const saveDraft = useCallback((): void => {
    const sent = draft.trim();
    if (sent === "") return;
    setDraft("");
    refocus();
    listRef.current?.scrollToOffset({ offset: 0, animated: isAnimated });
    void save(sent).then((saved) => {
      if (saved !== null) {
        successHaptic();
        // A note being sorted is announced where it was filed; saying "Saved." first would only talk over it.
        if (!isSortPending(saved)) announce(CAPTURE_COPY.saved);
        return;
      }
      errorHaptic();
      showToast(CAPTURE_COPY.saveFailed, "error");
      setDraft((current) => restoreDraft(sent, current));
    });
  }, [draft, refocus, isAnimated, save, announce, showToast]);

  // The chips need the lists: until they load (or if they don't) the rows wait.
  const loaded = listsQuery.data === undefined ? undefined : recentQuery.data?.items;
  const shown = useMemo(() => loaded?.filter((entry) => !hiddenIds.has(entry.id)), [loaded, hiddenIds]);
  const listsFailed = listsQuery.data === undefined && listsQuery.isError;

  return (
    <HeaderKeyboardAvoidingView>
      <RecentEntries
        context={context}
        entries={shown}
        isLoading={recentQuery.isLoading || listsQuery.isLoading}
        isRetrying={recentQuery.isFetching || listsQuery.isFetching}
        listRef={listRef}
        loadFailedMessage={recentLoadFailedMessage(listsFailed, recentQuery.isError)}
        onRetry={() => void reload()}
        refreshControl={refreshControl}
      />
      <CaptureComposer fieldRef={fieldRef} onChangeText={setDraft} onHeight={setComposerHeight} onSave={saveDraft} text={draft} />
      <EntrySheets context={context} isOpen={sheet.isOpen} onClose={sheet.close} onClosed={refocus} target={sheet.target} />
    </HeaderKeyboardAvoidingView>
  );
}
