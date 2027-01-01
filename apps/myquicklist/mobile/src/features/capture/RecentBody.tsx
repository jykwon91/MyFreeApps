import { SectionError, useTheme } from "@platform/mobile";
import { CAPTURE_COPY, LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { Text, View } from "react-native";
import { SKELETON_ROWS } from "../../constants/entryRow";
import EntryRowsSkeleton from "../entries/EntryRowsSkeleton";

interface RecentBodyProps {
  /** Loaded, with nothing in it. */
  isEmpty: boolean;
  isLoading: boolean;
  loadFailedMessage: string | null;
  isRetrying: boolean;
  onRetry: () => void;
}

/** "Just captured" with no rows: the empty line, a skeleton while they load, or the failure with Try again. */
export default function RecentBody({ isEmpty, isLoading, loadFailedMessage, isRetrying, onRetry }: RecentBodyProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (isEmpty) return <Text style={{ paddingHorizontal: spacing.lg, fontSize: fontSize.sm, color: colors.mutedForeground }}>{CAPTURE_COPY.recentEmpty}</Text>;
  if (isLoading || loadFailedMessage === null) return <EntryRowsSkeleton rows={SKELETON_ROWS} />;
  return (
    <View style={{ paddingHorizontal: spacing.lg }}>
      <SectionError isRetrying={isRetrying} message={loadFailedMessage} onRetry={onRetry} retryLabel={LISTS_COPY.tryAgain} />
    </View>
  );
}
