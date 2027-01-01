import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_MESSAGES, MAP_ROW_ICON_SIZE, MAP_SKELETON, MAP_TEST_IDS, MAP_VIEW } from "../../../constants/wowMap";
import type { MapTab } from "../../../types/MapTab";

/**
 * The World Map while its data loads: the where row, Find, the tabs, then the tab it opens on: the map's title bar
 * and the map, or the list's first rows, each as tall as the loaded one.
 */
export default function WorldMapSkeleton({ tab }: { tab: MapTab }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={MAP_MESSAGES.loading} style={{ flex: 1, gap: spacing.sm, paddingTop: spacing.sm }} testID={MAP_TEST_IDS.skeleton}>
      <View style={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
        <Skeleton height={MIN_TOUCH_TARGET} width="100%" />
        <Skeleton height={MIN_TOUCH_TARGET} width="100%" />
        <Skeleton height={MIN_TOUCH_TARGET + 2 * spacing.xs} width="100%" />
      </View>
      {tab === MAP_VIEW.map ? (
        <View style={{ flex: 1 }} testID={MAP_TEST_IDS.skeletonMap}>
          <View style={{ paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }}>
            <Skeleton height={MIN_TOUCH_TARGET} width="100%" />
          </View>
          <Skeleton borderRadius={0} height="100%" style={{ flex: 1 }} width="100%" />
        </View>
      ) : (
        <View style={{ gap: spacing.sm, paddingTop: spacing.lg, paddingHorizontal: spacing.lg }}>
          <Skeleton height={fontSize.lg} width="50%" />
          {Array.from({ length: MAP_SKELETON.rows }, (_, index) => (
            <View key={index} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={MAP_TEST_IDS.skeletonRow}>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <Skeleton height={MAP_ROW_ICON_SIZE} width={MAP_ROW_ICON_SIZE} />
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Skeleton height={fontSize.md} width="60%" />
                  <Skeleton height={fontSize.sm} width="80%" />
                </View>
              </View>
              <Skeleton height={MIN_TOUCH_TARGET} width="100%" />
            </View>
          ))}
        </View>
      )}
    </LoadingRegion>
  );
}
