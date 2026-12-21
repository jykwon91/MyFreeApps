import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PRE_BIS_PICK_ICON_SIZE, PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";

/** One slot card while the plan loads: the slot, the pick with its icon, where it comes from, the tick and "How to get it". */
export default function PreBisSlotSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={PRE_BIS_TEST_IDS.slotSkeleton}
    >
      <Skeleton height={fontSize.lg} width="30%" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Skeleton height={PRE_BIS_PICK_ICON_SIZE} width={PRE_BIS_PICK_ICON_SIZE} />
        <Skeleton height={fontSize.md} width="60%" />
      </View>
      <Skeleton height={fontSize.sm} width="50%" />
      <Skeleton height={MIN_TOUCH_TARGET} width="40%" />
      <Skeleton height={MIN_TOUCH_TARGET} width="35%" />
    </View>
  );
}
