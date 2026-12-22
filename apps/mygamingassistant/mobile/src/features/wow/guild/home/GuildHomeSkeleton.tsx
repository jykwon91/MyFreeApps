import { boardGroups } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { useGuildTileWidth } from "../../../../hooks/useGuildTileWidth";
import { GUILD_ICON_SIZES } from "../../../../constants/wowGuild";
import { GUILD_HOME_SKELETON, GUILD_HOME_TEST_IDS, GUILD_TILE_GAP } from "../../../../constants/wowGuildHome";
import SkeletonLine from "../../../shared/SkeletonLine";
import GuildRowSkeleton from "./GuildRowSkeleton";

/** The Home tab's shape while the guild loads: the shout-out card, the Arena (a tile row per group, then the board's rows), the heroes, the quests and the hot races (a guild with no race left shows no races, which the skeleton can't know). */
export default function GuildHomeSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tileWidth = useGuildTileWidth();
  const box = { gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border } as const;
  const card = { gap: spacing.xs, padding: spacing.md, borderWidth: 2, borderRadius: radius.md, borderColor: colors.border } as const;
  return (
    <View style={{ gap: spacing.lg }} testID={GUILD_HOME_TEST_IDS.skeleton}>
      <View style={{ ...card, gap: spacing.sm, padding: spacing.lg }} testID={GUILD_HOME_TEST_IDS.shoutoutSkeleton}>
        <Skeleton borderRadius={radius.full} height={fontSize.xs + spacing.sm * 2} width="55%" />
        <Skeleton height={MIN_TOUCH_TARGET} width="45%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="30%" />
      </View>
      <View style={box} testID={GUILD_HOME_TEST_IDS.arenaSkeleton}>
        <SkeletonLine textStyle={{ fontSize: fontSize.lg }} width="35%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="40%" />
        {boardGroups().map(([name]) => (
          <View key={name} style={{ gap: spacing.xs }}>
            <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="25%" />
            <View style={{ flexDirection: "row", gap: GUILD_TILE_GAP, overflow: "hidden" }}>
              {Array.from({ length: GUILD_HOME_SKELETON.tilesPerGroup }, (_, index) => (
                <View key={index} style={{ ...card, width: tileWidth }} testID={GUILD_HOME_TEST_IDS.tileSkeleton}>
                  <SkeletonLine textStyle={{ fontSize: fontSize.sm }} />
                  <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="70%" />
                </View>
              ))}
            </View>
          </View>
        ))}
        <SkeletonLine textStyle={{ fontSize: fontSize.lg }} width="50%" />
        <Skeleton height={MIN_TOUCH_TARGET} testID={GUILD_HOME_TEST_IDS.changeBoardSkeleton} width="35%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="70%" />
        <View style={{ gap: spacing.sm }}>
          {Array.from({ length: GUILD_HOME_SKELETON.rows }, (_, index) => (
            <GuildRowSkeleton key={index} />
          ))}
        </View>
      </View>
      <View style={box} testID={GUILD_HOME_TEST_IDS.heroesSkeleton}>
        <SkeletonLine textStyle={{ fontSize: fontSize.lg }} width="45%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="60%" />
        {Array.from({ length: GUILD_HOME_SKELETON.heroCards }, (_, index) => (
          <View key={index} style={card} testID={GUILD_HOME_TEST_IDS.heroSkeleton}>
            <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="50%" />
            <Skeleton height={MIN_TOUCH_TARGET} width="55%" />
            <SkeletonLine textStyle={{ fontSize: fontSize.xl }} width="25%" />
            <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="75%" />
          </View>
        ))}
      </View>
      <View style={box} testID={GUILD_HOME_TEST_IDS.questsSkeleton}>
        <SkeletonLine textStyle={{ fontSize: fontSize.lg }} width="40%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="55%" />
        {Array.from({ length: GUILD_HOME_SKELETON.questRows }, (_, index) => (
          <View key={index} style={{ ...card, flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1 }} testID={GUILD_HOME_TEST_IDS.questSkeleton}>
            <Skeleton borderRadius={radius.full} height={GUILD_ICON_SIZES.badgeMedallion} width={GUILD_ICON_SIZES.badgeMedallion} />
            <View style={{ flex: 1 }}>
              <SkeletonLine textStyle={{ fontSize: fontSize.sm }} />
              <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="60%" />
            </View>
          </View>
        ))}
      </View>
      <View style={box} testID={GUILD_HOME_TEST_IDS.racesSkeleton}>
        <SkeletonLine textStyle={{ fontSize: fontSize.lg }} width="35%" />
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="65%" />
        {Array.from({ length: GUILD_HOME_SKELETON.raceCards }, (_, index) => (
          <View key={index} style={card} testID={GUILD_HOME_TEST_IDS.raceSkeleton}>
            <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="50%" />
            <Skeleton height={MIN_TOUCH_TARGET} />
            <SkeletonLine textStyle={{ fontSize: fontSize.md }} width="10%" />
            <Skeleton height={MIN_TOUCH_TARGET} />
            <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="30%" />
          </View>
        ))}
      </View>
    </View>
  );
}
