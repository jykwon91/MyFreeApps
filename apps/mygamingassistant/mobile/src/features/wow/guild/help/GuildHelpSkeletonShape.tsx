import { HELP_TYPES } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { RESIST_SCHOOLS } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_SKELETON, GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import SkeletonLine from "../../../shared/SkeletonLine";
import GuildResistFightSkeletonShape from "./GuildResistFightSkeletonShape";

/** The Upgrades and Resistance fights chips. */
const VIEW_COUNT = 2;

interface GuildHelpSkeletonShapeProps {
  /** Only the cards, for while they are ranked or the simulation loads and the filters above them stay in place. */
  cardsOnly?: boolean;
  /** The Resistance fights view: the school chips, the intro and the fight where the upgrades have the "How this is ranked" line. */
  isResist?: boolean;
}

/**
 * The shape of the Help tab while it loads: the match chips, the filters line and the "How this is ranked" line (unless `cardsOnly`), then cards shaped as the loaded ones are
 * (member, slot and tags, the worn item, then the best option with its gain). Never alone: it sits in the guild screen's LoadingRegion, or in
 * `GuildHelpSkeleton`'s, so a screen reader hears "Loading" once.
 */
export default function GuildHelpSkeletonShape({ cardsOnly = false, isResist = false }: GuildHelpSkeletonShapeProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID={cardsOnly ? undefined : GUILD_TEST_IDS.helpSkeleton}>
      {cardsOnly ? null : (
        <>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg, overflow: "hidden" }}>
            {Array.from({ length: VIEW_COUNT }, (_, index) => (
              <Skeleton height={MIN_TOUCH_TARGET} key={index} width={GUILD_SKELETON.chipWidth} />
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg, overflow: "hidden" }}>
            {HELP_TYPES.map((type) => (
              <Skeleton height={MIN_TOUCH_TARGET} key={type} width={GUILD_SKELETON.chipWidth} />
            ))}
          </View>
          <Skeleton height={MIN_TOUCH_TARGET} width={GUILD_SKELETON.chipWidth} />
          {isResist ? (
            <>
              <SkeletonLine textStyle={{ fontSize: fontSize.sm }} />
              <View style={{ flexDirection: "row", gap: spacing.sm, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg, overflow: "hidden" }}>
                {Array.from({ length: RESIST_SCHOOLS.length }, (_, index) => (
                  <Skeleton height={MIN_TOUCH_TARGET} key={index} width={GUILD_SKELETON.chipWidth} />
                ))}
              </View>
              <GuildResistFightSkeletonShape />
            </>
          ) : (
            <Skeleton height={MIN_TOUCH_TARGET} width={GUILD_SKELETON.chipWidth} />
          )}
        </>
      )}
      {Array.from({ length: GUILD_SKELETON.helpCards }, (_, index) => (
        <View key={index} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GUILD_TEST_IDS.helpCardSkeleton}>
          <Skeleton height={fontSize.md} width="55%" />
          <Skeleton height={fontSize.md} width="40%" />
          <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="70%" />
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: MIN_TOUCH_TARGET }}>
            <Skeleton height={GUILD_ICON_SIZES.profession} width={GUILD_ICON_SIZES.profession} />
            <Skeleton height={fontSize.md} width="50%" />
          </View>
          <Skeleton height={fontSize.lg} width="35%" />
        </View>
      ))}
    </View>
  );
}
