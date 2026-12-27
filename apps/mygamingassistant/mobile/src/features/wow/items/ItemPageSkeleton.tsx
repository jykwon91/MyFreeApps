import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import DirectionsLinkSkeleton from "../shared/DirectionsLinkSkeleton";
import {
  ITEM_MESSAGES,
  ITEM_PAGE_ICON_SIZE,
  ITEM_SKELETON_ABOUT_TEST_ID,
  ITEM_SKELETON_DIRECTIONS_TEST_ID,
  ITEM_SOURCE_SKELETON_BLOCKS,
  ITEM_TEST_IDS,
  ITEM_TOOLTIP_SKELETON_LINES,
} from "../../../constants/wowItems";

/** Stands in for the item page: the header (icon, name, line), the tooltip card, then How to get it with its faction line and two blocks, each ending in its Directions link. */
export default function ItemPageSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const card = { gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={ITEM_MESSAGES.loadingItem} style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: "row", gap: spacing.md }} testID={ITEM_TEST_IDS.header}>
        <Skeleton height={ITEM_PAGE_ICON_SIZE} width={ITEM_PAGE_ICON_SIZE} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Skeleton height={fontSize.xl} width="60%" />
          <Skeleton height={fontSize.sm} width="80%" />
        </View>
      </View>
      <View style={card} testID={ITEM_TEST_IDS.tooltip}>
        <Skeleton height={fontSize.md} width="50%" />
        {Array.from({ length: ITEM_TOOLTIP_SKELETON_LINES }, (_, index) => (
          <Skeleton height={fontSize.md} key={index} width="40%" />
        ))}
      </View>
      <View style={card} testID={ITEM_TEST_IDS.howToGet}>
        <Skeleton height={fontSize.lg} width="40%" />
        <Skeleton height={fontSize.sm} width="70%" />
        {Array.from({ length: ITEM_SOURCE_SKELETON_BLOCKS }, (_, index) => (
          <View key={index} style={{ gap: spacing.xs }}>
            <Skeleton height={fontSize.md} width="35%" />
            <Skeleton height={fontSize.md} width="75%" />
            <Skeleton height={fontSize.sm} width="55%" />
            <DirectionsLinkSkeleton testID={ITEM_SKELETON_DIRECTIONS_TEST_ID} />
          </View>
        ))}
      </View>
      <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", borderTopWidth: 1, borderColor: colors.border }} testID={ITEM_SKELETON_ABOUT_TEST_ID}>
        <Skeleton height={fontSize.md} width="45%" />
      </View>
    </LoadingRegion>
  );
}
