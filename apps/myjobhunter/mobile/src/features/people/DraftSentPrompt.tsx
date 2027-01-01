import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PHONE_DRAFT_MESSAGES } from "../../constants/outreachDraft";
import type { DraftControlsProps } from "../../types/DraftControlsProps";

/** Shown after copying. The app can't know whether it was sent, so the user says so. */
export default function DraftSentPrompt({ controls }: DraftControlsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { sentStatus, isBusy, isMarking, markSent } = controls;
  if (sentStatus === null) return null;
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
      <Text style={{ color: colors.foreground, fontSize: fontSize.md }}>{MESSAGES.sentQuestion}</Text>
      <LoadingButton accessibilityHint={PHONE_DRAFT_MESSAGES.sentHint} disabled={isBusy && !isMarking} isLoading={isMarking} loadingText={MESSAGES.saving} onPress={markSent} variant="secondary">
        {sentStatus === "requested" ? MESSAGES.markRequested : MESSAGES.markMessaged}
      </LoadingButton>
    </View>
  );
}
