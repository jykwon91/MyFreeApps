import { useTheme } from "@platform/mobile";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { OUTBOX_STATE } from "@myquicklist/api-client/constants/outbox";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { ReactElement, RefObject } from "react";
import { FlatList, Text, type RefreshControlProps } from "react-native";
import { KEYBOARD_DISMISS_MODE } from "../../constants/keyboard";
import { TEST_IDS } from "../../constants/testIds";
import type { EntryListRef } from "../../types/EntryListRef";
import type { EntryRowContext } from "../../types/EntryRowContext";
import EntryRow from "../entries/EntryRow";
import OutboxFailedRow from "../outbox/OutboxFailedRow";
import RecentBody from "./RecentBody";
import RefreshNotice from "./RefreshNotice";

interface RecentEntriesProps {
  /** Undefined until both the notes and the lists (the chips need them) have loaded, unless notes are waiting on the phone: those always show. */
  entries: readonly Entry[] | undefined;
  context: EntryRowContext;
  isLoading: boolean;
  loadFailedMessage: string | null;
  isRetrying: boolean;
  onRetry: () => void;
  refreshControl: ReactElement<RefreshControlProps>;
  listRef: RefObject<EntryListRef | null>;
  /** Sends a note the server refused again. */
  onRetryWaiting: (clientId: string) => Promise<void>;
}

/**
 * "Just captured": the last ten notes, and any still on the phone, scrolling
 * above the note box; one the server refused gets its own row. Pull
 * down to refresh; drag to lower the keyboard. Taps on a chip work with the
 * keyboard up.
 */
export default function RecentEntries({ entries, context, isLoading, loadFailedMessage, isRetrying, onRetry, refreshControl, listRef, onRetryWaiting }: RecentEntriesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const hasRows = entries !== undefined && entries.length > 0;
  return (
    <FlatList
      ListEmptyComponent={
        <RecentBody isEmpty={entries !== undefined} isLoading={isLoading} isRetrying={isRetrying} loadFailedMessage={loadFailedMessage} onRetry={onRetry} />
      }
      ListHeaderComponent={
        <>
          <Text accessibilityRole="header" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {CAPTURE_COPY.recentHeading}
          </Text>
          {/* Shown when a load failed, a network failure included: one isn't retried quietly, it fails the query. With the
              phone saying it's offline and nothing failed (the loads came back, as an emulator in airplane mode still reaches
              a server on the host), there's nothing to say here; the offline banner says the phone is offline. */}
          {hasRows && loadFailedMessage !== null ? <RefreshNotice isRetrying={isRetrying} onRetry={onRetry} /> : null}
        </>
      }
      contentContainerStyle={{ paddingVertical: spacing.md, flexGrow: 1 }}
      data={entries}
      keyExtractor={(entry) => entry.client_id}
      keyboardDismissMode={KEYBOARD_DISMISS_MODE}
      keyboardShouldPersistTaps="handled"
      ref={listRef}
      refreshControl={refreshControl}
      renderItem={({ item }) =>
        context.waitingStates.get(item.client_id) === OUTBOX_STATE.FAILED ? (
          <OutboxFailedRow entry={item} onDelete={context.requestDelete} onRetry={onRetryWaiting} />
        ) : (
          <EntryRow context={context} entry={item} />
        )
      }
      style={{ flex: 1, backgroundColor: colors.background }}
      testID={TEST_IDS.recentList}
    />
  );
}
