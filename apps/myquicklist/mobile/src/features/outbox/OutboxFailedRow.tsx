import { LoadingButton, useTheme, useToast } from "@platform/mobile";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { setStringAsync } from "expo-clipboard";
import { Text, View } from "react-native";
import { OUTBOX_COPY } from "../../constants/outbox";
import { TEST_IDS } from "../../constants/testIds";

interface OutboxFailedRowProps {
  entry: Entry;
  onRetry: (clientId: string) => Promise<void>;
  onDelete: (entryId: string) => void;
}

/**
 * A note the server refused, kept on the phone and never sent again on its own: it says "Couldn't sync" and offers
 * Try again, Copy (to paste it somewhere else) and Delete (with the usual Undo).
 */
export default function OutboxFailedRow({ entry, onRetry, onDelete }: OutboxFailedRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();

  async function copy(): Promise<void> {
    try {
      await setStringAsync(entry.text);
      showToast(OUTBOX_COPY.copied, "success");
    } catch {
      showToast(OUTBOX_COPY.copyFailed, "error");
    }
  }

  async function retry(): Promise<void> {
    try {
      await onRetry(entry.client_id);
    } catch {
      showToast(OUTBOX_COPY.retryFailed, "error");
    }
  }

  return (
    <View
      style={{ gap: spacing.xs, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.background }}
      testID={TEST_IDS.outboxRowFailed}
    >
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }} testID={TEST_IDS.entryText}>
        {entry.text}
      </Text>
      <Text accessibilityHint={OUTBOX_COPY.failedHint} style={{ fontSize: fontSize.sm, color: colors.destructiveText }}>
        {OUTBOX_COPY.couldntSync}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <LoadingButton
          accessibilityLabel={OUTBOX_COPY.tryAgainLabel(entry.text)}
          loadingText={OUTBOX_COPY.retrying}
          onPress={retry}
          testID={TEST_IDS.outboxRetry}
          variant="secondary"
        >
          {OUTBOX_COPY.tryAgain}
        </LoadingButton>
        <LoadingButton accessibilityLabel={OUTBOX_COPY.copyLabel(entry.text)} onPress={copy} testID={TEST_IDS.outboxCopy} variant="ghost">
          {OUTBOX_COPY.copy}
        </LoadingButton>
        <LoadingButton accessibilityLabel={OUTBOX_COPY.deleteLabel(entry.text)} onPress={() => onDelete(entry.id)} testID={TEST_IDS.outboxDelete} variant="ghost">
          {OUTBOX_COPY.delete}
        </LoadingButton>
      </View>
    </View>
  );
}
