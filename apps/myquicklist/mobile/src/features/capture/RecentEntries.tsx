import { useTheme } from "@platform/mobile";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { ReactElement, RefObject } from "react";
import { FlatList, Text, type RefreshControlProps } from "react-native";
import { KEYBOARD_DISMISS_MODE } from "../../constants/keyboard";
import { TEST_IDS } from "../../constants/testIds";
import type { EntryListRef } from "../../types/EntryListRef";
import type { EntryRowContext } from "../../types/EntryRowContext";
import EntryRow from "../entries/EntryRow";
import RecentBody from "./RecentBody";

interface RecentEntriesProps {
  /** Undefined until both the notes and the lists (the chips need them) have loaded. */
  entries: readonly Entry[] | undefined;
  context: EntryRowContext;
  isLoading: boolean;
  loadFailedMessage: string | null;
  isRetrying: boolean;
  onRetry: () => void;
  refreshControl: ReactElement<RefreshControlProps>;
  listRef: RefObject<EntryListRef | null>;
}

/**
 * "Just captured": the last ten notes, scrolling above the note box. Pull
 * down to refresh; drag to lower the keyboard. Taps on a chip work with the
 * keyboard up.
 */
export default function RecentEntries({ entries, context, isLoading, loadFailedMessage, isRetrying, onRetry, refreshControl, listRef }: RecentEntriesProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <FlatList
      ListEmptyComponent={
        <RecentBody isEmpty={entries !== undefined} isLoading={isLoading} isRetrying={isRetrying} loadFailedMessage={loadFailedMessage} onRetry={onRetry} />
      }
      ListHeaderComponent={
        <Text accessibilityRole="header" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {CAPTURE_COPY.recentHeading}
        </Text>
      }
      contentContainerStyle={{ paddingVertical: spacing.md, flexGrow: 1 }}
      data={entries}
      keyExtractor={(entry) => entry.client_id}
      keyboardDismissMode={KEYBOARD_DISMISS_MODE}
      keyboardShouldPersistTaps="handled"
      ref={listRef}
      refreshControl={refreshControl}
      renderItem={({ item }) => <EntryRow context={context} entry={item} />}
      style={{ flex: 1, backgroundColor: colors.background }}
      testID={TEST_IDS.recentList}
    />
  );
}
