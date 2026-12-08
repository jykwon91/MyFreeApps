import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { QUESTS_MESSAGES, QUESTS_SKELETON_ROWS, QUESTS_TEST_IDS } from "../../../constants/wowQuests";

/** Stands in for the page below the About row (which is first, loaded or not): the search field, the zone row, the filter bar, a count, then quest rows (name, then level, faction and zone). */
export default function QuestsSkeleton() {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={QUESTS_MESSAGES.loading} style={{ gap: spacing.md }}>
      <View testID={QUESTS_TEST_IDS.search}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View testID={QUESTS_TEST_IDS.zone}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }} testID={QUESTS_TEST_IDS.filterBar}>
        <Skeleton height={MIN_TOUCH_TARGET} width="35%" />
      </View>
      <View testID={QUESTS_TEST_IDS.count}>
        <Skeleton height={fontSize.sm} width="45%" />
      </View>
      <View>
        {Array.from({ length: QUESTS_SKELETON_ROWS }, (_, index) => (
          <View key={index} style={{ gap: spacing.xs, minHeight: MIN_TOUCH_TARGET, paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border }} testID={QUESTS_TEST_IDS.row}>
            <Skeleton height={fontSize.md} width="65%" />
            <Skeleton height={fontSize.sm} width="45%" />
          </View>
        ))}
      </View>
    </LoadingRegion>
  );
}
