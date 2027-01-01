import { HeaderKeyboardAvoidingView, useMotion, useRefresh, useToastBottomInset } from "@platform/mobile";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { RECENT_ENTRIES_LIMIT } from "@myquicklist/api-client/constants/entryLimits";
import { usePollPendingEntries } from "@myquicklist/api-client/hooks/usePollPendingEntries";
import { useSortAnnouncements } from "@myquicklist/api-client/hooks/useSortAnnouncements";
import { useGetRecentEntriesQuery, useLazyPeekEntriesQuery } from "@myquicklist/api-client/store/entriesApi";
import { useGetListsQuery } from "@myquicklist/api-client/store/listsApi";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { isSortPending } from "@myquicklist/api-client/utils/isSortPending";
import { listsById } from "@myquicklist/api-client/utils/listsById";
import { withOutboxRows } from "@myquicklist/api-client/utils/withOutboxRows";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useActiveScreen } from "../../hooks/useActiveScreen";
import { useAnnouncer } from "../../hooks/useAnnouncer";
import { useCaptureSave } from "../../hooks/useCaptureSave";
import { useDeferredDelete } from "../../hooks/useDeferredDelete";
import { useEntryActions } from "../../hooks/useEntryActions";
import { useEntrySheet } from "../../hooks/useEntrySheet";
import { useCaptureLinkFocus } from "../../hooks/useCaptureLinkFocus";
import { useKeyboardOnShow } from "../../hooks/useKeyboardOnShow";
import type { EntryListRef } from "../../types/EntryListRef";
import type { EntryRowContext } from "../../types/EntryRowContext";
import type { TextInputRef } from "../../types/TextInputRef";
import { isHiddenEntry } from "../../utils/isHiddenEntry";
import { outboxRowEntry } from "../../utils/outboxRowEntry";
import { recentLoadFailedMessage } from "../../utils/recentLoadFailedMessage";
import EntrySheets from "../entries/EntrySheets";
import OfflineBanner from "../outbox/OfflineBanner";
import { useOutbox } from "../outbox/useOutbox";
import CaptureComposer from "./CaptureComposer";
import RecentEntries from "./RecentEntries";

const NO_ENTRIES: readonly Entry[] = [];
const NO_LISTS: readonly QuickList[] = [];
const RECENT_LISTING = { listing: {}, limit: RECENT_ENTRIES_LIMIT };

/**
 * The first tab: jot a note, see it filed. The keyboard opens whenever the
 * tab shows and comes back after a sheet. Save keeps the note on the phone
 * first and clears the box at once (its row shows straight away), so the next
 * note can go while the last is still sending, or while there's no signal:
 * notes still on the phone show among the rest until they sync.
 * The chips need the lists, so if those don't load it says so (with Try
 * again) instead of showing every note as Unsorted. While a note is being
 * sorted, and the tab and app are showing, it looks again every 2 s.
 */
export default function CaptureScreen() {
  const listsQuery = useGetListsQuery();
  const recentQuery = useGetRecentEntriesQuery();
  const [peek] = useLazyPeekEntriesQuery();
  const { isAnimated } = useMotion();
  const isActive = useActiveScreen();
  const announce = useAnnouncer(isActive);
  const fieldRef = useRef<TextInputRef>(null);
  const listRef = useRef<EntryListRef>(null);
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
  const outbox = useOutbox();
  const { waitingStates, subscribeSent } = outbox;
  const actions = useEntryActions(byId);
  const sheet = useEntrySheet();
  const context: EntryRowContext = useMemo(
    () => ({ lists, listsById: byId, stalledIds, waitingStates, actions, requestDelete, openSheet: sheet.open }),
    [lists, byId, stalledIds, waitingStates, actions, requestDelete, sheet.open],
  );

  const { refetch: refetchLists } = listsQuery;
  const { refetch: refetchRecent } = recentQuery;
  const reload = useCallback(() => Promise.all([refetchLists(), refetchRecent()]), [refetchLists, refetchRecent]);
  const { refreshControl } = useRefresh(reload, [listsQuery.error, recentQuery.error]);
  const refocus = useCallback(() => fieldRef.current?.focus(), []);

  // A note being sorted is announced where it was filed; saying "Saved." first would only talk over it.
  useEffect(
    () =>
      subscribeSent((saved: Entry) => {
        if (!isSortPending(saved)) announce(CAPTURE_COPY.saved);
      }),
    [subscribeSent, announce],
  );
  const capture = useCaptureSave(announce);
  const { saveDraft } = capture;
  useCaptureLinkFocus(fieldRef, capture.draft.length);
  const saveFromBox = useCallback((): void => {
    if (!saveDraft()) return;
    refocus();
    listRef.current?.scrollToOffset({ offset: 0, animated: isAnimated });
  }, [saveDraft, refocus, isAnimated]);

  // The chips need the lists: until they load (or if they don't) the rows wait.
  const loaded = listsQuery.data === undefined ? undefined : recentQuery.data?.items;
  const unsortedId = lists.find((list) => list.is_system)?.id ?? "";
  const waiting = useMemo(() => outbox.entries.flatMap((row) => outboxRowEntry(row, unsortedId) ?? []), [outbox.entries, unsortedId]);
  // Notes on the phone come from the phone, not the server: they show whether or not the server's notes and lists loaded.
  const shown = useMemo(() => {
    const rows = withOutboxRows(loaded ?? NO_ENTRIES, waiting).filter((entry) => !isHiddenEntry(entry, hiddenIds));
    // With the server's notes not in, no rows isn't "nothing captured yet": keep the skeleton or the failure.
    if (loaded === undefined && rows.length === 0) return undefined;
    return rows;
  }, [loaded, waiting, hiddenIds]);
  const listsFailed = listsQuery.data === undefined && listsQuery.isError;

  return (
    <HeaderKeyboardAvoidingView>
      <OfflineBanner />
      <RecentEntries
        context={context}
        entries={shown}
        isLoading={recentQuery.isLoading || listsQuery.isLoading}
        isRetrying={recentQuery.isFetching || listsQuery.isFetching}
        listRef={listRef}
        loadFailedMessage={recentLoadFailedMessage(listsFailed, recentQuery.isError)}
        onRetry={() => void reload()}
        onRetryWaiting={outbox.retry}
        refreshControl={refreshControl}
      />
      {/* The toast sits above the box. */}
      <View onLayout={(event) => setComposerHeight(event.nativeEvent.layout.height)}>
        <CaptureComposer fieldRef={fieldRef} onChangeText={capture.changeDraft} onSave={saveFromBox} isLocked={capture.isLocked} isSaving={capture.isSendingNow} refusal={capture.refusal} text={capture.draft} />
      </View>
      <EntrySheets context={context} entries={shown ?? NO_ENTRIES} isOpen={sheet.isOpen} onClose={sheet.close} onClosed={refocus} target={sheet.target} />
    </HeaderKeyboardAvoidingView>
  );
}
