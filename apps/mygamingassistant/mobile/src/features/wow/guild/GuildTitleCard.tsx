import { GUILD_TITLE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildTitles";
import { GUILD_TITLE_TIER_STYLES } from "@mygamingassistant/api-client/wow/data/guild/titleTiers";
import { challengerLine } from "@mygamingassistant/api-client/wow/lib/guild/guildChase";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import GuildMemberName from "./GuildMemberName";
import GuildTitleMedallion from "./GuildTitleMedallion";
import GuildTitlePip from "./GuildTitlePip";

interface GuildTitleCardProps {
  title: GuildTitle;
}

/** One title in the Hall of Titles: the medallion and its rarity, a line of flavour, what it's for and the number, who holds it, and who's closest behind. */
export default function GuildTitleCard({ title }: GuildTitleCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const quality = useWowQualityColors();
  const style = GUILD_TITLE_TIER_STYLES[title.tier];
  const color = quality[title.tier];
  return (
    <View
      style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 2, borderRadius: radius.md, borderColor: style.accent, backgroundColor: colors.card }}
      testID={GUILD_TEST_IDS.title}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <GuildTitleMedallion icon={title.icon} size={GUILD_ICON_SIZES.titleMedallion} tier={title.tier} />
        <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.xs }}>
          {title.weekly ? <GuildTitlePip color={color} label={GUILD_TITLE_COPY.weekly} /> : null}
          {title.milestone ? <GuildTitlePip color={color} label={GUILD_TITLE_COPY.first} /> : null}
          <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "700", color }}>{title.title}</Text>
        </View>
        <Text style={{ fontSize: fontSize.xs, fontWeight: "600", color, textTransform: "uppercase" }}>{style.label}</Text>
      </View>
      <Text style={{ fontSize: fontSize.sm, fontStyle: "italic", color: colors.mutedForeground }}>{title.flavor}</Text>
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>
        {title.earnedFor} · {title.display}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
        {title.holders.map((holder) => (
          <GuildMemberName isLarge key={holder.slug} member={holder} />
        ))}
      </View>
      {title.challenger ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{challengerLine(title.boardId, title.challenger)}</Text> : null}
    </View>
  );
}
