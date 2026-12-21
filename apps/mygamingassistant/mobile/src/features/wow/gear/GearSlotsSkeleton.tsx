import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { TOP_ITEMS_PER_SLOT } from "@mygamingassistant/api-client/wow/data/gear/gearPageConfig";
import { GEAR_SLOT_GROUPS } from "@mygamingassistant/api-client/wow/data/gear/gearSlotGroups";
import { groupUsable } from "@mygamingassistant/api-client/wow/gear/gearFilters";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { BUILDS_ICON_SIZE, BUILDS_MESSAGES, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";

/** The slot cards while the item data loads: one card per slot this class fills, with the rows each shows. */
export default function GearSlotsSkeleton({ classId }: { classId: WowClassId }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const groups = GEAR_SLOT_GROUPS.filter((group) => groupUsable(group, classId));
  return (
    <LoadingRegion label={BUILDS_MESSAGES.loadingGear} style={{ gap: spacing.lg }} testID={BUILDS_TEST_IDS.slotsSkeleton}>
      {groups.map((group) => (
        <View
          key={group.id}
          style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
          testID={BUILDS_TEST_IDS.slotSkeleton}
        >
          <Skeleton height={fontSize.lg} width="35%" />
          {Array.from({ length: TOP_ITEMS_PER_SLOT }, (_, row) => (
            <View key={row} style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <Skeleton height={BUILDS_ICON_SIZE} width={BUILDS_ICON_SIZE} />
                <Skeleton height={fontSize.md} width="60%" />
              </View>
              <Skeleton height={fontSize.sm} width="45%" />
              <Skeleton height={fontSize.sm} width="55%" />
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <Skeleton height={fontSize.sm + 2 * spacing.sm} width="28%" />
                <Skeleton height={fontSize.sm + 2 * spacing.sm} width="32%" />
              </View>
              <Skeleton height={fontSize.sm} width="70%" />
              <Skeleton height={fontSize.sm} width="50%" />
              <Skeleton height={MIN_TOUCH_TARGET} width="35%" />
            </View>
          ))}
        </View>
      ))}
    </LoadingRegion>
  );
}
