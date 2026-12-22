import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_BAR, GUILD_HOME_ICON_SIZES, GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import SkeletonLine from "../../../shared/SkeletonLine";

/** One board row while it loads: the medal, the name's line, class and bar, the number. */
export default function GuildRowSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={GUILD_HOME_TEST_IDS.rowSkeleton}>
      <Skeleton borderRadius={radius.full} height={GUILD_HOME_ICON_SIZES.medal} width={GUILD_HOME_ICON_SIZES.medal} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Skeleton height={MIN_TOUCH_TARGET} width="60%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="40%" />
        <Skeleton height={GUILD_BAR.height} />
      </View>
      <SkeletonLine textStyle={{ fontSize: fontSize.md }} width={48} />
    </View>
  );
}
