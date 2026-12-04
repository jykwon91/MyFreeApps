import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";

/** The search, family and sort fields, the count, then beasts. */
export default function BeastsSkeleton({ rows }: { rows: number }) {
  const { spacing, fontSize } = useTheme();
  return (
    <>
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={fontSize.sm} width="40%" />
      {Array.from({ length: rows }, (_, index) => (
        <View key={index} style={{ gap: spacing.xs }}>
          <Skeleton height={fontSize.md} width="45%" />
          <Skeleton height={fontSize.sm} width="80%" />
          <Skeleton height={fontSize.sm} width="65%" />
        </View>
      ))}
    </>
  );
}
