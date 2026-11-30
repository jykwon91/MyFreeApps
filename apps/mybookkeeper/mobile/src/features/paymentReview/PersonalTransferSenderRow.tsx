import { PERSONAL_TRANSFER_LABELS as L } from "@mybookkeeper/api-client/constants/personalTransferLabels";
import { ClampedText, LoadingButton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PERSONAL_TRANSFER_SENDER_MESSAGES as MESSAGES } from "../../constants/personalTransferSenders";
import type { PersonalTransferSenderRowProps } from "../../types/PersonalTransferSenderRowProps";

export default function PersonalTransferSenderRow({ sender, canWrite, isForgetting, isBusy, onForget }: PersonalTransferSenderRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View
      style={{ gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}
      testID="personal-transfer-sender"
    >
      <View style={{ gap: spacing.xs }}>
        <ClampedText numberOfLines={1} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {sender.display_name}
        </ClampedText>
        {sender.payer_handle ? (
          <ClampedText numberOfLines={1} style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
            {sender.payer_handle}
          </ClampedText>
        ) : null}
      </View>
      {canWrite ? (
        <LoadingButton
          accessibilityHint={MESSAGES.forgetHint}
          accessibilityLabel={L.forgetAria(sender.display_name)}
          disabled={isBusy}
          isLoading={isForgetting}
          loadingText={MESSAGES.removing}
          onPress={() => onForget(sender)}
          variant="secondary"
        >
          {L.forget}
        </LoadingButton>
      ) : null}
    </View>
  );
}
