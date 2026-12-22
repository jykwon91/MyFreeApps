import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { MAP_MESSAGES, MAP_TEST_IDS } from "../../../constants/wowMap";

/** The map picture didn't load: the grid shows instead, and this says so with a way to try again. */
export default function MapArtFailed({ onRetry }: { onRetry: () => void }) {
  const { colors, spacing, fontSize, radius } = useTheme();
  return (
    <View
      style={{ position: "absolute", top: spacing.sm, left: spacing.xl + spacing.sm, right: spacing.sm, flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}
      testID={MAP_TEST_IDS.artFailed}
    >
      <Text style={{ flex: 1, fontSize: fontSize.sm, color: colors.foreground }}>{MAP_MESSAGES.artFailed}</Text>
      <LoadingButton onPress={onRetry} variant="secondary">
        {MAP_MESSAGES.retry}
      </LoadingButton>
    </View>
  );
}
