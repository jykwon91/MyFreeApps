import { LoadingButton, useTheme } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { Text, View } from "react-native";
import { OUTBOX_COPY } from "../../constants/outbox";
import { TEST_IDS } from "../../constants/testIds";

interface RefreshNoticeProps {
  isRetrying: boolean;
  onRetry: () => void;
}

/** Over "Just captured" when the server's notes or lists didn't load but there are rows to show: says so, with Try again, and leaves the rows. */
export default function RefreshNotice({ isRetrying, onRetry }: RefreshNoticeProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View
      style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}
      testID={TEST_IDS.refreshNotice}
    >
      <Text accessibilityLiveRegion="polite" style={{ flexShrink: 1, fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {OUTBOX_COPY.refreshFailed}
      </Text>
      <LoadingButton isLoading={isRetrying} onPress={onRetry} variant="ghost">
        {LISTS_COPY.tryAgain}
      </LoadingButton>
    </View>
  );
}
