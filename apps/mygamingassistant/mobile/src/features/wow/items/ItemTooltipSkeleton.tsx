import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { ITEM_MESSAGES, ITEM_SHEET_SKELETON_LINES, ITEM_SHEET_TEST_IDS } from "../../../constants/wowItems";

/** Stands in for the details sheet's tooltip while the item's shard loads: its name, then its lines. */
export default function ItemTooltipSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={ITEM_MESSAGES.loadingStats}>
      <View
        style={{ gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
        testID={ITEM_SHEET_TEST_IDS.skeleton}
      >
        <Skeleton height={fontSize.md} width="50%" />
        {Array.from({ length: ITEM_SHEET_SKELETON_LINES }, (_, index) => (
          <Skeleton height={fontSize.md} key={index} width="40%" />
        ))}
      </View>
    </LoadingRegion>
  );
}
