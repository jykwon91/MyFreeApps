import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PERSONAL_TRANSFER_SENDER_MESSAGES, PERSONAL_TRANSFER_SENDER_SKELETON_ROWS } from "../../constants/personalTransferSenders";

export default function PersonalTransferSendersSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={PERSONAL_TRANSFER_SENDER_MESSAGES.loading} testID="personal-transfer-senders-skeleton">
      {PERSONAL_TRANSFER_SENDER_SKELETON_ROWS.map((row) => (
        <View key={row} style={{ gap: spacing.xs, paddingVertical: spacing.sm }}>
          <Skeleton height={18} width="55%" />
          <Skeleton height={14} width="35%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
