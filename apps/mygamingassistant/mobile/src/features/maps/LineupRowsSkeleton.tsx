import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";

const ROW_COUNT = 4;

/** The lineup rows, without the minimap and filters above them, as the screen shows them while a filter loads. */
export default function LineupRowsSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={MAP_BOARD_MESSAGES.loading} style={{ gap: spacing.md }}>
      {Array.from({ length: ROW_COUNT }, (_, index) => (
        <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <View style={{ gap: spacing.xs }}>
            <Skeleton height={40} width={64} />
            <Skeleton height={40} width={64} />
          </View>
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Skeleton height={fontSize.md} width="70%" />
            <Skeleton height={fontSize.md} width="40%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
