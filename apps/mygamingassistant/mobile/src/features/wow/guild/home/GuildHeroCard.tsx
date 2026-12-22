import type { BoardHero } from "@mygamingassistant/api-client/wow/types/guild/boardHero";
import { useTheme } from "@platform/mobile";
import Crown from "lucide-react-native/icons/crown";
import { Text, View } from "react-native";
import { GUILD_HOME_COLORS, GUILD_HOME_ICON_SIZES, GUILD_HOME_TEST_IDS, GUILD_TINT } from "../../../../constants/wowGuildHome";
import GuildMemberName from "../GuildMemberName";

interface GuildHeroCardProps {
  hero: BoardHero;
}

/** One gains board's leader: a crown, what they led, their name large in class colour, then "+N", and who is chasing them. */
export default function GuildHeroCard({ hero }: GuildHeroCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 2, borderRadius: radius.md, borderColor: `${GUILD_HOME_COLORS.hero}${GUILD_TINT.border}`, backgroundColor: `${GUILD_HOME_COLORS.hero}${GUILD_TINT.faint}` }}
      testID={GUILD_HOME_TEST_IDS.hero}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
        <Crown color={GUILD_HOME_COLORS.goldDeep} importantForAccessibility="no" size={GUILD_HOME_ICON_SIZES.crown} />
        <Text style={{ flex: 1, fontSize: fontSize.xs, fontWeight: "600", color: colors.mutedForeground, textTransform: "uppercase" }}>{hero.board.label}</Text>
      </View>
      <GuildMemberName isLarge member={hero.leader.member} />
      <Text style={{ fontSize: fontSize.xl, fontWeight: "800", color: colors.foreground }}>{hero.leader.display}</Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{hero.hint}</Text>
    </View>
  );
}
