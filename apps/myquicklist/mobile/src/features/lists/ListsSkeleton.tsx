import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SKELETON_CHIP_WIDTH, SKELETON_ROWS, SKELETON_TABS } from "../../constants/entryRow";
import { TEST_IDS } from "../../constants/testIds";
import EntryRowsSkeleton from "../entries/EntryRowsSkeleton";

/** Stands in for the list segments and the first list's rows while the lists load. */
export default function ListsSkeleton() {
  const { spacing, radius } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg }}
        testID={TEST_IDS.tabsSkeleton}
      >
        {Array.from({ length: SKELETON_TABS }, (_, index) => (
          <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} key={index} width={SKELETON_CHIP_WIDTH} />
        ))}
      </View>
      <View style={{ paddingHorizontal: spacing.lg }}>
        <EntryRowsSkeleton rows={SKELETON_ROWS} />
      </View>
    </View>
  );
}
