import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_SKELETON, GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import SkeletonLine from "../../../shared/SkeletonLine";

/**
 * The shape of the boss fight while it loads, as `GuildResistFight` draws it: the boss and raid line, why, the boss's spells, the raids note and the
 * three fold rows ("Where the numbers come from" and the two about folds). Never alone: it sits in a LoadingRegion (`GuildResistFightSkeleton`, or the guild screen's), so a screen reader hears "Loading" once.
 */
export default function GuildResistFightSkeletonShape() {
  const { spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={GUILD_TEST_IDS.resistFightSkeleton}>
      <SkeletonLine textStyle={{ fontSize: fontSize.md }} width="60%" />
      {Array.from({ length: GUILD_SKELETON.resistFightLines }, (_, index) => (
        <SkeletonLine key={index} textStyle={{ fontSize: fontSize.sm }} width={index === 0 ? "90%" : "75%"} />
      ))}
      {Array.from({ length: GUILD_SKELETON.resistFolds }, (_, index) => (
        <Skeleton height={MIN_TOUCH_TARGET} key={index} width="55%" />
      ))}
    </View>
  );
}
