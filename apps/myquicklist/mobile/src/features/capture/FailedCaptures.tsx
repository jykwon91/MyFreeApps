import { LoadingButton, useTheme } from "@platform/mobile";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { Text, View } from "react-native";
import { TEST_IDS } from "../../constants/testIds";

interface FailedCapturesProps {
  /** Notes whose save failed while the box held newer words, oldest first. */
  notes: readonly string[];
  retryingNotes: ReadonlySet<string>;
  onRetry: (text: string) => void;
}

/** Just above the note box: each note that didn't save, with Try again, which sends the same capture (no duplicate if the first did arrive). */
export default function FailedCaptures({ notes, retryingNotes, onRetry }: FailedCapturesProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (notes.length === 0) return null;
  return (
    <View accessibilityLabel={CAPTURE_COPY.failedNotesLabel} style={{ borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card }} testID={TEST_IDS.failedCaptures}>
      {notes.map((text) => (
        <View key={text} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}>
          <Text numberOfLines={2} style={{ flex: 1, fontSize: fontSize.sm, color: colors.destructiveText }}>
            {text}
          </Text>
          <LoadingButton
            accessibilityLabel={CAPTURE_COPY.retrySaveLabel(text)}
            isLoading={retryingNotes.has(text)}
            loadingText={CAPTURE_COPY.retryingSave}
            onPress={() => onRetry(text)}
            variant="secondary"
          >
            {CAPTURE_COPY.retrySave}
          </LoadingButton>
        </View>
      ))}
    </View>
  );
}
