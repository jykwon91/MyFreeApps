import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";

/** One card of the dungeon runs, route or enchants while the plan loads: a title, a place and a few lines. */
export default function PreBisCardSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={PRE_BIS_TEST_IDS.cardSkeleton}
    >
      <Skeleton height={fontSize.lg} width="55%" />
      <Skeleton height={fontSize.sm} width="45%" />
      <Skeleton height={fontSize.md} width="90%" />
      <Skeleton height={fontSize.md} width="75%" />
    </View>
  );
}
