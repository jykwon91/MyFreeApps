import { PERSONAL_TRANSFER_LABELS as L } from "@mybookkeeper/api-client/constants/personalTransferLabels";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import PersonalTransferSendersBody from "./PersonalTransferSendersBody";

/** The senders Payment Review skips, each with a way to stop skipping them. */
export default function PersonalTransferSenders() {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.lg }} testID="personal-transfer-senders">
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {L.sendersHeading}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{L.sendersHelp}</Text>
      <PersonalTransferSendersBody />
    </View>
  );
}
