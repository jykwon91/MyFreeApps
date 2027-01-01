import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import DirectionsLinkSkeleton from "../shared/DirectionsLinkSkeleton";
import { FOOD_ICON_SIZE, FOOD_MESSAGES, FOOD_SKELETON, FOOD_TEST_IDS } from "../../../constants/wowFood";

/** Stands in for the food page: its name and summary, then the effect, recipe, price, ingredients (each with where to get it and its Directions link) and cooking-spot cards. */
export default function FoodDetailSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const card = { gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={FOOD_MESSAGES.loadingFood} style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }} testID={FOOD_TEST_IDS.header}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Skeleton height={FOOD_ICON_SIZE} width={FOOD_ICON_SIZE} />
          <View style={{ flex: 1 }}>
            <Skeleton height={fontSize.xl} width="65%" />
          </View>
        </View>
        <Skeleton height={fontSize.md} width="85%" />
      </View>
      <View style={card} testID={FOOD_TEST_IDS.effect}>
        <Skeleton height={fontSize.lg} width="35%" />
        <Skeleton height={fontSize.md} width="60%" />
        <Skeleton height={fontSize.md} width="75%" />
      </View>
      <View style={card} testID={FOOD_TEST_IDS.recipe}>
        <Skeleton height={fontSize.lg} width="45%" />
        <Skeleton height={fontSize.md} width="70%" />
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View style={card} testID={FOOD_TEST_IDS.prices}>
        <Skeleton height={fontSize.lg} width="35%" />
        <Skeleton height={fontSize.md} width="80%" />
        <Skeleton height={fontSize.md} width="80%" />
      </View>
      <View style={card} testID={FOOD_TEST_IDS.reagents}>
        <Skeleton height={fontSize.lg} width="40%" />
        {Array.from({ length: FOOD_SKELETON.reagents }, (_, index) => (
          <View key={index} style={{ gap: spacing.sm }} testID={FOOD_TEST_IDS.reagent}>
            <Skeleton height={MIN_TOUCH_TARGET} />
            <Skeleton height={fontSize.md} width="60%" />
            <DirectionsLinkSkeleton testID={FOOD_TEST_IDS.directionsSkeleton} />
          </View>
        ))}
      </View>
      <View style={card} testID={FOOD_TEST_IDS.cookAt}>
        <Skeleton height={fontSize.lg} width="40%" />
        <Skeleton height={fontSize.md} width="90%" />
      </View>
    </LoadingRegion>
  );
}
