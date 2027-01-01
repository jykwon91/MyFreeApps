import { FIRSTS_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { formatShortDay } from "@mygamingassistant/api-client/wow/lib/guild/formatShortDay";
import { GUILD_MILESTONE_TIER } from "@mygamingassistant/api-client/wow/data/guild/guildMilestones";
import { GUILD_TITLE_TIER_STYLES } from "@mygamingassistant/api-client/wow/data/guild/titleTiers";
import type { GuildFirst } from "@mygamingassistant/api-client/wow/types/guild/guildFirst";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import GuildMemberName from "./GuildMemberName";
import GuildTitleMedallion from "./GuildTitleMedallion";

interface GuildFirstCardProps {
  first: GuildFirst;
}

/** One first: the legendary medallion beside the title (or the race's name) and what it was for, who did it, the flavor line, and the day we first saw it. A first from the last week says "New". */
export default function GuildFirstCard({ first }: GuildFirstCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const quality = useWowQualityColors();
  const accent = GUILD_TITLE_TIER_STYLES[GUILD_MILESTONE_TIER].accent;
  return (
    <View style={{ gap: spacing.sm, padding: spacing.lg, borderWidth: 2, borderRadius: radius.md, borderColor: accent, backgroundColor: colors.card }} testID={GUILD_TEST_IDS.first}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <GuildTitleMedallion icon={first.icon} size={GUILD_ICON_SIZES.firstMedallion} tier={GUILD_MILESTONE_TIER} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
            <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "800", color: quality[GUILD_MILESTONE_TIER] }}>{first.title}</Text>
            {first.isNew ? (
              <Text style={{ fontSize: fontSize.xs, fontWeight: "700", color: colors.foreground, borderWidth: 1, borderColor: colors.foreground, borderRadius: radius.full, paddingHorizontal: spacing.sm, textTransform: "uppercase" }}>{FIRSTS_COPY.newBadge}</Text>
            ) : null}
          </View>
          <Text style={{ fontSize: fontSize.xs, fontWeight: "600", color: colors.mutedForeground, textTransform: "uppercase" }}>{first.earnedFor}</Text>
        </View>
      </View>
      <GuildMemberName isLarge member={first.holder} />
      {first.flavor ? <Text style={{ fontSize: fontSize.sm, fontStyle: "italic", color: colors.mutedForeground }}>{first.flavor}</Text> : null}
      {first.day ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{FIRSTS_COPY.firstSeen(formatShortDay(first.day))}</Text> : null}
    </View>
  );
}
