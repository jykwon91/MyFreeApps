import { useTheme } from "@platform/mobile";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { ReactElement, RefObject } from "react";
import { ScrollView, Text, type RefreshControlProps } from "react-native";
import type { EntryRowContext } from "../../types/EntryRowContext";
import type { ScrollViewRef } from "../../types/ScrollViewRef";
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
  scrollRef: RefObject<ScrollViewRef | null>;
}

/** "Just captured": the last ten notes, scrolling above the note box. Pull down to refresh. */
export default function RecentEntries({ entries, context, isLoading, loadFailedMessage, isRetrying, onRetry, refreshControl, scrollRef }: RecentEntriesProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <ScrollView
      contentContainerStyle={{ paddingVertical: spacing.md, flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      ref={scrollRef}
      refreshControl={refreshControl}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <Text accessibilityRole="header" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {CAPTURE_COPY.recentHeading}
      </Text>
      <RecentBody
        context={context}
        entries={entries}
        isLoading={isLoading}
        isRetrying={isRetrying}
        loadFailedMessage={loadFailedMessage}
        onRetry={onRetry}
      />
    </ScrollView>
  );
}
