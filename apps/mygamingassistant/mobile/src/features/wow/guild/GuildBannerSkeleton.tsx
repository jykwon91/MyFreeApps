import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_SKELETON, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import SkeletonLine from "../../shared/SkeletonLine";

/** The banner's shape: faction line, the name, the three chips, then the master and roster lines on the card. */
export default function GuildBannerSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ overflow: "hidden", borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={GUILD_TEST_IDS.bannerSkeleton}>
      <View style={{ gap: spacing.md, padding: spacing.lg }}>
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="45%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.xl }} width="70%" />
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {Array.from({ length: GUILD_SKELETON.bannerChips }, (_, index) => (
            <Skeleton height={fontSize.sm + spacing.sm + spacing.xs} key={index} width={GUILD_SKELETON.bannerChipWidth} />
          ))}
        </View>
      </View>
      <View style={{ gap: spacing.xs, padding: spacing.md }}>
        <Skeleton height={MIN_TOUCH_TARGET} width="60%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="50%" />
      </View>
    </View>
  );
}
