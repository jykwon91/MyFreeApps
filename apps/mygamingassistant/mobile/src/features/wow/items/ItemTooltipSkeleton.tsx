import { LoadingRegion, useTheme } from "@platform/mobile";
import { View } from "react-native";
import SkeletonLine from "../../shared/SkeletonLine";
import { ITEM_MESSAGES, ITEM_SHEET_SKELETON_LINES, ITEM_SHEET_TEST_IDS } from "../../../constants/wowItems";

/** Stands in for the details sheet's tooltip while the item's shard loads: its name, then its lines, spaced and as tall as the tooltip's own text. */
export default function ItemTooltipSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const text = { fontSize: fontSize.md };
  return (
    <LoadingRegion label={ITEM_MESSAGES.loadingStats}>
      <View
        style={{ gap: spacing.xs, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
        testID={ITEM_SHEET_TEST_IDS.skeleton}
      >
        <SkeletonLine textStyle={text} width="50%" />
        {Array.from({ length: ITEM_SHEET_SKELETON_LINES }, (_, index) => (
          <SkeletonLine key={index} textStyle={text} width="40%" />
        ))}
      </View>
    </LoadingRegion>
  );
}
