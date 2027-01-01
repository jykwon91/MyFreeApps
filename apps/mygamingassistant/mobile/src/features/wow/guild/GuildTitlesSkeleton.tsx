import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_SKELETON, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import SkeletonLine from "../../shared/SkeletonLine";

/** The Titles tab's shape: heading and tagline, then a card per title. */
export default function GuildTitlesSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID={GUILD_TEST_IDS.titlesSkeleton}>
      <View style={{ gap: spacing.xs }}>
        <SkeletonLine textStyle={{ fontSize: fontSize.xl }} width="45%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="70%" />
      </View>
      {Array.from({ length: GUILD_SKELETON.titleCards }, (_, index) => (
        <View key={index} style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 2, borderRadius: radius.md, borderColor: colors.border }} testID={GUILD_TEST_IDS.titleSkeleton}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Skeleton height={GUILD_ICON_SIZES.titleMedallion} width={GUILD_ICON_SIZES.titleMedallion} />
            <SkeletonLine textStyle={{ fontSize: fontSize.lg }} width="50%" />
          </View>
          <SkeletonLine textStyle={{ fontSize: fontSize.sm }} />
          <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="60%" />
          <Skeleton height={MIN_TOUCH_TARGET} width="40%" />
        </View>
      ))}
    </View>
  );
}
