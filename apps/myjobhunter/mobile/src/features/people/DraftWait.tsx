import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { ActivityIndicator, Text, View } from "react-native";
import { PHONE_DRAFT_MESSAGES } from "../../constants/outreachDraft";

/** The wait while the draft is written: what is happening, and that closing the sheet doesn't lose it. Read out only when asked to. */
export default function DraftWait({ isAnnounced }: { isAnnounced: boolean }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  // Announced once, on both platforms; a live region as well would have Android read it twice.
  useAnnouncement(isAnnounced ? PHONE_DRAFT_MESSAGES.waitHeading : undefined, "polite");
  return (
    <View
      accessibilityState={{ busy: true }}
      style={{ alignItems: "center", gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}
      testID="draft-wait"
    >
      <ActivityIndicator accessibilityLabel={MESSAGES.writing} color={colors.mutedForeground} size="large" />
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.lg, fontWeight: "600", textAlign: "center" }}>
        {PHONE_DRAFT_MESSAGES.waitHeading}
      </Text>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm, textAlign: "center" }}>{PHONE_DRAFT_MESSAGES.waitBody}</Text>
    </View>
  );
}
