import { GUILD_TITLE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildTitles";
import type { GuildTitles as GuildTitlesData } from "@mygamingassistant/api-client/wow/types/guild/guildTitles";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../constants/wowGuild";
import GuildTitleCard from "./GuildTitleCard";

interface GuildTitlesProps {
  titles: GuildTitlesData;
}

/** The Titles tab, the Hall of Titles: every guild title, rarest first, with its holders; any skipped for a big tie; and the footnote that they're not in-game titles. */
export default function GuildTitles({ titles }: GuildTitlesProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID={GUILD_TEST_IDS.titles}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "800", color: colors.foreground }}>{GUILD_TITLE_COPY.heading}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GUILD_TITLE_COPY.tagline}</Text>
      </View>
      {titles.awarded.length === 0 ? (
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{GUILD_TITLE_COPY.empty}</Text>
      ) : (
        <View accessibilityLabel={GUILD_TITLE_COPY.listLabel} style={{ gap: spacing.md }}>
          {titles.awarded.map((title) => (
            <GuildTitleCard key={title.boardId} title={title} />
          ))}
        </View>
      )}
      {titles.skipped.map((skipped) => (
        <Text key={skipped.title} style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{GUILD_TITLE_COPY.skipped(skipped.title, skipped.earnedFor)}</Text>
      ))}
      {titles.awarded.length > 0 ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{GUILD_TITLE_COPY.note}</Text> : null}
    </View>
  );
}
