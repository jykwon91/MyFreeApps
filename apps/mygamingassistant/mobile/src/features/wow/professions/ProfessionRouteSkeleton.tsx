import { SHOPPING_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/shoppingText";
import { RECIPE_VENDORS_SECTION } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_SKELETON_ROWS, PROFESSIONS_TEST_IDS, PROFESSION_ICON_SIZE, VENDORS_SKELETON_CARDS } from "../../../constants/wowProfessions";
import SectionCard from "../shared/SectionCard";

/** Stands in for the route: its section, the skill field, the prices panel, the cost lines with the route choice, then route cards (range and recipe, make count, materials, learn). */
export default function ProfessionRouteSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={PROFESSIONS_MESSAGES.loadingRoute} style={{ gap: spacing.lg }} testID={PROFESSIONS_TEST_IDS.skeleton}>
      <SectionCard title={PROFESSIONS_MESSAGES.route}>
        <View style={{ gap: spacing.md }}>
          <Skeleton height={fontSize.md} width="80%" />
          <Skeleton height={MIN_TOUCH_TARGET} />
          <Skeleton height={fontSize.sm} width="60%" />
          <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={PROFESSIONS_TEST_IDS.pricesSkeleton}>
            <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
            <Skeleton height={fontSize.sm} width="70%" />
          </View>
          <Skeleton height={fontSize.sm} width="50%" />
          <Skeleton height={fontSize.sm} width="75%" />
          <Skeleton height={MIN_TOUCH_TARGET} />
          <Skeleton height={fontSize.sm} width="65%" />
          {Array.from({ length: PROFESSIONS_SKELETON_ROWS }, (_, index) => (
            <View key={index} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <Skeleton height={fontSize.md} width={56} />
                <Skeleton height={PROFESSION_ICON_SIZE} width={PROFESSION_ICON_SIZE} />
                <Skeleton height={fontSize.md} width="45%" />
              </View>
              <Skeleton height={fontSize.sm} width="55%" />
              <Skeleton height={fontSize.sm} width="30%" />
              <Skeleton height={PROFESSION_ICON_SIZE} width="70%" />
              <Skeleton height={fontSize.sm} width="65%" />
            </View>
          ))}
        </View>
      </SectionCard>
      <SectionCard title={RECIPE_VENDORS_SECTION.title}>
        <View style={{ gap: spacing.md }}>
          <Skeleton height={fontSize.sm} width="80%" />
          <Skeleton height={fontSize.sm} width="60%" />
          <Skeleton height={MIN_TOUCH_TARGET} />
          {Array.from({ length: VENDORS_SKELETON_CARDS }, (_, index) => (
            <View key={index} style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={PROFESSIONS_TEST_IDS.vendorsSkeleton}>
              <Skeleton height={fontSize.md} width="60%" />
              <Skeleton height={fontSize.sm} width="45%" />
              <Skeleton height={fontSize.sm} width="30%" />
              <Skeleton height={MIN_TOUCH_TARGET} width="40%" />
              <Skeleton height={MIN_TOUCH_TARGET} width="55%" />
            </View>
          ))}
        </View>
      </SectionCard>
      <SectionCard title={SHOPPING_TEXT.title}>
        <View style={{ gap: spacing.md }}>
          <Skeleton height={fontSize.sm} width="75%" />
          <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={PROFESSIONS_TEST_IDS.shoppingSkeleton}>
            <Skeleton height={fontSize.lg} width="40%" />
            <Skeleton height={fontSize.sm} width="70%" />
          </View>
        </View>
      </SectionCard>
    </LoadingRegion>
  );
}
