import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAP_MESSAGES, MAP_ROW_ICON_SIZE, MAP_SKELETON, MAP_TEST_IDS } from "../../../constants/wowMap";

/** The World Map while its data loads: the where row, Find, the tabs and the list's first rows, each as tall as the loaded one. */
export default function WorldMapSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={MAP_MESSAGES.loading} style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm }} testID={MAP_TEST_IDS.skeleton}>
      <Skeleton height={MIN_TOUCH_TARGET} width="100%" />
      <Skeleton height={MIN_TOUCH_TARGET} width="100%" />
      <Skeleton height={MIN_TOUCH_TARGET + 2 * spacing.xs} width="100%" />
      <View style={{ gap: spacing.sm, paddingTop: spacing.lg }}>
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
    </LoadingRegion>
  );
}
