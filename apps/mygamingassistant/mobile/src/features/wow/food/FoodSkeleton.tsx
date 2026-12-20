import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { FOOD_MESSAGES, FOOD_SKELETON, FOOD_TEST_IDS } from "../../../constants/wowFood";
import FoodNameRowSkeleton from "./FoodNameRowSkeleton";

/** Stands in for the picker: the inputs card, the echo line, a restore section of rows, the cooked-food heading, the best pick and its runners-up. */
export default function FoodSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const card = { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={FOOD_MESSAGES.loading} style={{ gap: spacing.lg }}>
      <View style={{ ...card, gap: spacing.md }} testID={FOOD_TEST_IDS.inputs}>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          {[0, 1].map((index) => (
            <View key={index} style={{ flex: 1, gap: spacing.xs }}>
              <Skeleton height={fontSize.sm} width="60%" />
              <Skeleton height={MIN_TOUCH_TARGET} />
            </View>
          ))}
        </View>
        {[0, 1, 2].map((index) => (
          <View key={index} style={{ gap: spacing.xs }}>
            <Skeleton height={fontSize.sm} width="25%" />
            <Skeleton height={MIN_TOUCH_TARGET} />
          </View>
        ))}
      </View>
      <View testID={FOOD_TEST_IDS.summary}>
        <Skeleton height={fontSize.md} width="80%" />
      </View>
      <View style={{ gap: spacing.sm }} testID={`${FOOD_TEST_IDS.restore}-food`}>
        <Skeleton height={fontSize.lg} width="30%" />
        <Skeleton height={fontSize.sm} width="50%" />
        {Array.from({ length: FOOD_SKELETON.restoreRows }, (_, index) => (
          <View key={index} style={card} testID={FOOD_TEST_IDS.restoreOption}>
            <FoodNameRowSkeleton />
            <Skeleton height={fontSize.md} width="55%" />
            <Skeleton height={fontSize.sm} width="75%" />
          </View>
        ))}
      </View>
      <View style={{ gap: spacing.md }} testID={FOOD_TEST_IDS.cooked}>
        <Skeleton height={fontSize.xl} width="65%" />
        <View style={{ ...card, borderWidth: 2, padding: spacing.lg }} testID={FOOD_TEST_IDS.topPick}>
          <Skeleton height={fontSize.xs} width="25%" />
          <FoodNameRowSkeleton />
          <Skeleton height={fontSize.md} width="90%" />
          <Skeleton height={fontSize.sm} width="70%" />
        </View>
        <View style={{ gap: spacing.sm }} testID={FOOD_TEST_IDS.runnersUp}>
          <Skeleton height={fontSize.lg} width="30%" />
          {Array.from({ length: FOOD_SKELETON.runnersUp }, (_, index) => (
            <View key={index} style={card} testID={FOOD_TEST_IDS.pickRow}>
              <FoodNameRowSkeleton />
              <Skeleton height={fontSize.md} width="60%" />
              <Skeleton height={fontSize.sm} width="70%" />
            </View>
          ))}
        </View>
      </View>
    </LoadingRegion>
  );
}
