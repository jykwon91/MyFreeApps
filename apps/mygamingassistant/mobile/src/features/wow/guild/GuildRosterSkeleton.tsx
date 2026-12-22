import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_SKELETON, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import SkeletonLine from "../../shared/SkeletonLine";

/** The Roster tab's shape: the profession chips, the search and the three pickers, the count, then member cards. */
export default function GuildRosterSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const picker = (
    <View style={{ flex: 1, gap: spacing.xs }}>
      <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="30%" />
      <Skeleton height={MIN_TOUCH_TARGET} />
    </View>
  );
  return (
    <View style={{ gap: spacing.md }} testID={GUILD_TEST_IDS.rosterSkeleton}>
      <View style={{ flexDirection: "row", gap: spacing.sm, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg, overflow: "hidden" }}>
        {Array.from({ length: GUILD_SKELETON.chips }, (_, index) => (
          <Skeleton height={MIN_TOUCH_TARGET} key={index} width={GUILD_SKELETON.chipWidth} />
        ))}
      </View>
      <Skeleton height={MIN_TOUCH_TARGET} />
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        {picker}
        {picker}
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
        {picker}
        <Skeleton height={MIN_TOUCH_TARGET} width={MIN_TOUCH_TARGET} />
      </View>
      <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="45%" />
      {Array.from({ length: GUILD_SKELETON.rows }, (_, index) => (
        <View key={index} style={{ gap: spacing.xs, paddingHorizontal: spacing.md, paddingBottom: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={GUILD_TEST_IDS.rosterRowSkeleton}>
          <Skeleton height={MIN_TOUCH_TARGET} width="50%" />
          <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="70%" />
          <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="85%" />
        </View>
      ))}
    </View>
  );
}
