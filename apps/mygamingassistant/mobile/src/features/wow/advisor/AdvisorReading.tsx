import { useTheme } from "@platform/mobile";
import { ActivityIndicator, Text, View } from "react-native";
import { ADVISOR_MESSAGES, ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";

/**
 * Shown while the files are read. The parse that follows blocks the JavaScript thread for seconds, so this is drawn first and its spinner is the
 * phone's own (it keeps turning while the JavaScript is busy). The spinner sits above the words, so a large text size has room.
 */
export default function AdvisorReading() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      accessibilityLabel={`${ADVISOR_MESSAGES.readingFiles} ${ADVISOR_MESSAGES.readingNote}`}
      accessibilityRole="progressbar"
      accessibilityState={{ busy: true }}
      accessible
      style={{ alignItems: "center", gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.background }}
      testID={ADVISOR_TEST_IDS.reading}
    >
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground, textAlign: "center" }}>{ADVISOR_MESSAGES.readingFiles}</Text>
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground, textAlign: "center" }}>{ADVISOR_MESSAGES.readingNote}</Text>
    </View>
  );
}
