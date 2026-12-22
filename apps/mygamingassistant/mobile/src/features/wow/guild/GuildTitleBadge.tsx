import { GUILD_TITLE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildTitles";
import { guildTitleLabel } from "@mygamingassistant/api-client/wow/lib/guild/guildTitleLabel";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES } from "../../../constants/wowGuild";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import GuildTitleMedallion from "./GuildTitleMedallion";
import GuildTitlePip from "./GuildTitlePip";

interface GuildTitleBadgeProps {
  title: GuildTitle;
}

/** A guild title by a member's name: its medallion and bold name in the tier's colour, with "This week" or "First" where it applies. */
export default function GuildTitleBadge({ title }: GuildTitleBadgeProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const quality = useWowQualityColors();
  const color = quality[title.tier];
  return (
    <View
      accessible
      accessibilityLabel={guildTitleLabel(title)}
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, alignSelf: "flex-start", borderWidth: 1, borderColor: color, borderRadius: radius.md, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, backgroundColor: colors.card }}
    >
      <GuildTitleMedallion icon={title.icon} size={GUILD_ICON_SIZES.badgeMedallion} tier={title.tier} />
      {title.weekly ? <GuildTitlePip color={color} label={GUILD_TITLE_COPY.weekly} /> : null}
      {title.milestone ? <GuildTitlePip color={color} label={GUILD_TITLE_COPY.first} /> : null}
      <Text style={{ fontSize: fontSize.sm, fontWeight: "700", color }}>{title.title}</Text>
    </View>
  );
}
