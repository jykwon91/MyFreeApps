import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { DROP_RECIPE_ICON_SIZE, DROP_RECIPES_MESSAGES, DROP_RECIPES_SKELETON_CARDS, DROP_RECIPES_TEST_IDS } from "../../../constants/wowDropRecipes";

/** Stands in for the page below the About row: the character note, the profession field, the order, the filter bar, a count, then recipe cards (icon and name, skill, kinds of place, best spot). */
export default function DropRecipesSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card };
  return (
    <LoadingRegion label={DROP_RECIPES_MESSAGES.loading} style={{ gap: spacing.md }}>
      <View testID={DROP_RECIPES_TEST_IDS.known}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View testID={DROP_RECIPES_TEST_IDS.profession}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View testID={DROP_RECIPES_TEST_IDS.sort}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }} testID={DROP_RECIPES_TEST_IDS.filterBar}>
        <Skeleton height={MIN_TOUCH_TARGET} width="35%" />
      </View>
      <View testID={DROP_RECIPES_TEST_IDS.count}>
        <Skeleton height={fontSize.sm} width="30%" />
      </View>
      {Array.from({ length: DROP_RECIPES_SKELETON_CARDS }, (_, index) => (
        <View key={index} style={box} testID={DROP_RECIPES_TEST_IDS.card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Skeleton height={DROP_RECIPE_ICON_SIZE} width={DROP_RECIPE_ICON_SIZE} />
            <Skeleton height={fontSize.lg} width="60%" />
          </View>
          <Skeleton height={fontSize.sm} width="35%" />
          <Skeleton height={fontSize.md} width="25%" />
          <Skeleton height={fontSize.md} width="85%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
