import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SERVER_STATUS_MESSAGES, STATUS_DOT_SIZE, STATUS_SKELETON_ROWS } from "../../../constants/serverStatus";

/** Stands in for the live status: the summary, a row per ruleset (dot, name, state) and the checked line. */
export default function LiveStatusSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={SERVER_STATUS_MESSAGES.loadingLive} style={{ gap: spacing.md }}>
      <Skeleton height={fontSize.lg} width="55%" />
      {Array.from({ length: STATUS_SKELETON_ROWS }, (_, index) => (
        <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Skeleton borderRadius={STATUS_DOT_SIZE / 2} height={STATUS_DOT_SIZE} width={STATUS_DOT_SIZE} />
          <Skeleton height={fontSize.md} width="40%" />
          <View style={{ flex: 1 }} />
          <Skeleton height={fontSize.lg} width={56} />
        </View>
      ))}
      <Skeleton height={fontSize.sm} width="70%" />
    </LoadingRegion>
  );
}
