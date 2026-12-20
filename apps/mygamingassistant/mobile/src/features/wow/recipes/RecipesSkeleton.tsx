import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RECIPE_ICON_SIZE, RECIPES_MESSAGES, RECIPES_SKELETON_ROWS, RECIPES_TEST_IDS } from "../../../constants/wowRecipes";
import RecipePrompt from "./RecipePrompt";

interface RecipesSkeletonProps {
  /** The route already has a search or filter: closed rows will load; else the prompt. */
  isListing: boolean;
}

/** Stands in for the screen: the search, the profession chips, "Makes", the faction, then closed recipe rows (or the prompt, which is fixed words). */
export default function RecipesSkeleton({ isListing }: RecipesSkeletonProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={RECIPES_MESSAGES.loading} style={{ flex: 1, gap: spacing.md, padding: spacing.lg, backgroundColor: colors.background }}>
      <View testID={RECIPES_TEST_IDS.search}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }} testID={RECIPES_TEST_IDS.professions}>
        <Skeleton height={MIN_TOUCH_TARGET} width="22%" />
        <Skeleton height={MIN_TOUCH_TARGET} width="34%" />
        <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
      </View>
      <View testID={RECIPES_TEST_IDS.category}>
        <Skeleton height={MIN_TOUCH_TARGET + fontSize.sm} />
      </View>
      <View testID={RECIPES_TEST_IDS.faction}>
        <Skeleton height={MIN_TOUCH_TARGET + fontSize.sm} />
      </View>
      {isListing ? (
        Array.from({ length: RECIPES_SKELETON_ROWS }, (_, index) => (
          <View
            key={index}
            style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
            testID={RECIPES_TEST_IDS.skeletonRow}
          >
            <Skeleton height={RECIPE_ICON_SIZE} width={RECIPE_ICON_SIZE} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Skeleton height={fontSize.md} width="60%" />
              <Skeleton height={fontSize.sm} width="45%" />
              <Skeleton height={fontSize.sm} width="85%" />
            </View>
          </View>
        ))
      ) : (
        <RecipePrompt />
      )}
    </LoadingRegion>
  );
}
