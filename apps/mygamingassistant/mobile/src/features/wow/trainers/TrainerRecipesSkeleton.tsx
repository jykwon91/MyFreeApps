import { TRAINER_PANEL_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PROFESSION_ICON_SIZE } from "../../../constants/wowProfessions";
import { TRAINER_PANEL_SKELETON_PRICE_WIDTH, TRAINER_PANEL_SKELETON_ROWS, TRAINER_TEST_IDS } from "../../../constants/wowTrainers";

/** The trainer's recipe list as it will look: the skill field, then a row per recipe. */
export default function TrainerRecipesSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={TRAINER_PANEL_COPY.loading} style={{ gap: spacing.md }} testID={TRAINER_TEST_IDS.panelSkeleton}>
      <Skeleton height={fontSize.xl * 2} width="40%" />
      {Array.from({ length: TRAINER_PANEL_SKELETON_ROWS }, (_, index) => (
        <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }} testID={TRAINER_TEST_IDS.panelRecipe}>
          <Skeleton height={PROFESSION_ICON_SIZE} width={PROFESSION_ICON_SIZE} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Skeleton height={fontSize.md} width="65%" />
            <Skeleton height={fontSize.sm} width="35%" />
          </View>
          <Skeleton height={fontSize.md} width={TRAINER_PANEL_SKELETON_PRICE_WIDTH} />
        </View>
      ))}
    </LoadingRegion>
  );
}
