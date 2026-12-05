import { CHIP_HEIGHT, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";

/** The heading, search, Filters button, source note row and count, then ruled beasts with their tags. */
export default function BeastsSkeleton({ rows }: { rows: number }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <>
      <Skeleton height={fontSize.lg} width="45%" />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={fontSize.sm} width="40%" />
      {Array.from({ length: rows }, (_, index) => (
        <View key={index} style={{ gap: spacing.xs, paddingTop: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
          <Skeleton height={fontSize.md} width="45%" />
          <Skeleton height={CHIP_HEIGHT} width="30%" />
          <Skeleton height={fontSize.sm} width="80%" />
          <Skeleton height={fontSize.sm} width="65%" />
        </View>
      ))}
    </>
  );
}
