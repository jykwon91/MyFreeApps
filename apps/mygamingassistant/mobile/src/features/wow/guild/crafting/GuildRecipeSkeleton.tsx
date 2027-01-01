import { RECIPE_SEARCH_COPY, RECIPE_SKELETON_ROWS } from "@mygamingassistant/api-client/wow/data/guild/recipeSearchConfig";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import SkeletonLine from "../../../shared/SkeletonLine";

/** The matching recipes while the first search runs: cards shaped as the loaded ones are (icon, name and profession tag, then a crafter's line). */
export default function GuildRecipeSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={RECIPE_SEARCH_COPY.searching} style={{ gap: spacing.sm }}>
      {Array.from({ length: RECIPE_SKELETON_ROWS }, (_, index) => (
        <View key={index} style={{ gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GUILD_TEST_IDS.recipeSkeleton}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: MIN_TOUCH_TARGET }}>
            <Skeleton height={GUILD_ICON_SIZES.profession} width={GUILD_ICON_SIZES.profession} />
            <Skeleton height={fontSize.md} width="45%" />
            <Skeleton height={fontSize.md} width={80} />
          </View>
          <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}>
            <SkeletonLine textStyle={{ fontSize: fontSize.md }} width="70%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
