import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import SkeletonLine from "../../../shared/SkeletonLine";

/** The Who can craft? tab's shape while the guild loads: the search box and the line under it. */
export default function GuildCraftingSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={GUILD_TEST_IDS.craftingSkeleton}>
      <Skeleton height={MIN_TOUCH_TARGET} />
      <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="80%" />
    </View>
  );
}
