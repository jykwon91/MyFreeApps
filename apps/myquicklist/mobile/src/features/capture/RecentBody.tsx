import { SectionError, useTheme } from "@platform/mobile";
import { CAPTURE_COPY, LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { Text } from "react-native";
import { SKELETON_ROWS } from "../../constants/entryRow";
import { TEST_IDS } from "../../constants/testIds";
import type { EntryRowContext } from "../../types/EntryRowContext";
import EntryRows from "../entries/EntryRows";
import EntryRowsSkeleton from "../entries/EntryRowsSkeleton";

interface RecentBodyProps {
  entries: readonly Entry[] | undefined;
  context: EntryRowContext;
  isLoading: boolean;
  loadFailedMessage: string | null;
  isRetrying: boolean;
  onRetry: () => void;
}

/** Under "Just captured": rows, a skeleton while they load, the failure with Try again, or the empty line. */
export default function RecentBody({ entries, context, isLoading, loadFailedMessage, isRetrying, onRetry }: RecentBodyProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (entries !== undefined) {
    if (entries.length === 0) {
      return <Text style={{ paddingHorizontal: spacing.lg, fontSize: fontSize.sm, color: colors.mutedForeground }}>{CAPTURE_COPY.recentEmpty}</Text>;
    }
    return <EntryRows context={context} entries={entries} testID={TEST_IDS.recentList} />;
  }
  if (isLoading || loadFailedMessage === null) return <EntryRowsSkeleton rows={SKELETON_ROWS} />;
  return <SectionError isRetrying={isRetrying} message={loadFailedMessage} onRetry={onRetry} retryLabel={LISTS_COPY.tryAgain} />;
}
