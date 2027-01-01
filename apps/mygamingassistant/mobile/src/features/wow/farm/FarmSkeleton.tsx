import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { ScrollView, View } from "react-native";
import DirectionsLinkSkeleton from "../shared/DirectionsLinkSkeleton";
import { FARM_MATERIAL_ICON_SIZE, FARM_MESSAGES, FARM_RECIPE_ICON_SIZE, FARM_SKELETON, FARM_TEST_IDS } from "../../../constants/wowFarm";

/** The page while it loads: the recipe's name, the faction and level card, the materials strip and a few material cards, each as tall as the loaded one. */
export default function FarmSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const card = { gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={FARM_MESSAGES.loading} style={{ gap: spacing.lg }} testID={FARM_TEST_IDS.skeleton}>
      <View style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Skeleton height={FARM_RECIPE_ICON_SIZE} width={FARM_RECIPE_ICON_SIZE} />
          <View style={{ flex: 1 }}>
            <Skeleton height={fontSize.xl} width="65%" />
          </View>
        </View>
        <Skeleton height={fontSize.md} width="50%" />
        <Skeleton height={MIN_TOUCH_TARGET} width="40%" />
      </View>
      <View style={card}>
        <Skeleton height={MIN_TOUCH_TARGET} />
        <Skeleton height={MIN_TOUCH_TARGET} />
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <Skeleton height={fontSize.sm} width="45%" />
      <View style={{ gap: spacing.xs }}>
        <Skeleton height={fontSize.md} width="30%" />
        <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.lg }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
          {Array.from({ length: FARM_SKELETON.chips }, (_, index) => (
            <View key={index} testID={FARM_TEST_IDS.skeletonChip}>
              <Skeleton height={MIN_TOUCH_TARGET} width={FARM_SKELETON.chipWidth} />
            </View>
          ))}
        </ScrollView>
      </View>
      {Array.from({ length: FARM_SKELETON.sections }, (_, index) => (
        <View key={index} style={card} testID={FARM_TEST_IDS.skeletonMaterial}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Skeleton height={FARM_MATERIAL_ICON_SIZE} width={FARM_MATERIAL_ICON_SIZE} />
            <View style={{ flex: 1 }}>
              <Skeleton height={fontSize.lg} width="55%" />
            </View>
          </View>
          <Skeleton height={fontSize.sm} width="30%" />
          <Skeleton height={fontSize.md} width="85%" />
          {Array.from({ length: FARM_SKELETON.rows }, (_, row) => (
            <View key={row} style={{ gap: spacing.xs }}>
              <Skeleton height={fontSize.md} width="75%" />
              <DirectionsLinkSkeleton testID={FARM_TEST_IDS.skeletonDirections} />
            </View>
          ))}
        </View>
      ))}
    </LoadingRegion>
  );
}
