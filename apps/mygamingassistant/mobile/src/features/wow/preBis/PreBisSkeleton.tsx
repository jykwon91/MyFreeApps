import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { preBisSlotCount } from "@mygamingassistant/api-client/wow/lib/preBis/preBisSlotCount";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PRE_BIS_MESSAGES, PRE_BIS_PICK_ICON_SIZE, PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";

/** The plan while it loads: the notice, the summary, the part picker and a card per slot, each drawn as tall as the loaded one. */
export default function PreBisSkeleton({ classId }: { classId: WowClassId }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={PRE_BIS_MESSAGES.loading} style={{ gap: spacing.lg }} testID={PRE_BIS_TEST_IDS.skeleton}>
      <View style={box}>
        <Skeleton height={fontSize.md} width="90%" />
        <Skeleton height={fontSize.sm} width="70%" />
      </View>
      <View style={box} testID={PRE_BIS_TEST_IDS.summarySkeleton}>
        <Skeleton height={fontSize.md} width="45%" />
        <Skeleton height={fontSize.md} width="65%" />
      </View>
      <Skeleton height={MIN_TOUCH_TARGET + 2 * spacing.xs} testID={PRE_BIS_TEST_IDS.sectionsSkeleton} width="100%" />
      <View style={{ gap: spacing.md }}>
        <Skeleton height={fontSize.lg} width="50%" />
        {Array.from({ length: preBisSlotCount(classId) }, (_, index) => (
          <View key={index} style={{ ...box, gap: spacing.sm }} testID={PRE_BIS_TEST_IDS.slotSkeleton}>
            <Skeleton height={fontSize.lg} width="30%" />
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Skeleton height={PRE_BIS_PICK_ICON_SIZE} width={PRE_BIS_PICK_ICON_SIZE} />
              <Skeleton height={fontSize.md} width="60%" />
            </View>
            <Skeleton height={fontSize.sm} width="50%" />
            <Skeleton height={MIN_TOUCH_TARGET} width="40%" />
            <Skeleton height={MIN_TOUCH_TARGET} width="35%" />
          </View>
        ))}
      </View>
    </LoadingRegion>
  );
}
