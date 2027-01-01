import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_SKELETON, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import SkeletonLine from "../../shared/SkeletonLine";

/** The Firsts tab's shape: heading and tagline, a card per first, and the "up for grabs" line. */
export default function GuildFirstsSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID={GUILD_TEST_IDS.firstsSkeleton}>
      <View style={{ gap: spacing.xs }}>
        <SkeletonLine textStyle={{ fontSize: fontSize.xl }} width="30%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} />
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="60%" />
      </View>
      {Array.from({ length: GUILD_SKELETON.firstCards }, (_, index) => (
        <View key={index} style={{ gap: spacing.sm, padding: spacing.lg, borderWidth: 2, borderRadius: radius.md, borderColor: colors.border }} testID={GUILD_TEST_IDS.firstSkeleton}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Skeleton height={GUILD_ICON_SIZES.firstMedallion} width={GUILD_ICON_SIZES.firstMedallion} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <SkeletonLine textStyle={{ fontSize: fontSize.lg }} width="60%" />
              <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="80%" />
            </View>
          </View>
          <Skeleton height={MIN_TOUCH_TARGET} width="45%" />
          <SkeletonLine textStyle={{ fontSize: fontSize.sm }} />
          <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="40%" />
        </View>
      ))}
    </View>
  );
}
