import { LoadingRegion, TextLineSkeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";

const ROWS = 6;

/** Stands in for the list of places while it loads: the same rows, a name over a line of detail. */
export default function PlaceListSkeleton() {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <LoadingRegion>
      {Array.from({ length: ROWS }, (_unused, index) => (
        <View key={index} style={{ gap: spacing.xs, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <TextLineSkeleton fontSize={fontSize.md} fontWeight="500" width="55%" />
          <TextLineSkeleton fontSize={fontSize.sm} width="35%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
