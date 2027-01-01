import { FACTION_LABELS } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { GUILD_BANNER_COPY, GUILD_BANNER_FALLBACK, GUILD_BANNER_STYLES } from "@mygamingassistant/api-client/wow/data/guild/guildBannerConfig";
import { guildBannerChips } from "@mygamingassistant/api-client/wow/lib/guild/guildBannerChips";
import { guildTotals } from "@mygamingassistant/api-client/wow/lib/guild/guildTotals";
import type { GuildRefresh } from "@mygamingassistant/api-client/wow/types/guild/guildRefresh";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";
import { useTheme } from "@platform/mobile";
import Mountain from "lucide-react-native/icons/mountain";
import Swords from "lucide-react-native/icons/swords";
import Trophy from "lucide-react-native/icons/trophy";
import { Text, View } from "react-native";
import { GUILD_BANNER, GUILD_ICON_SIZES, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import GuildBannerFooter from "./GuildBannerFooter";

const CHIP_ICONS = { hks: Swords, dungeons: Mountain, cap: Trophy } as const;

interface GuildBannerProps {
  guild: GuildResponse;
  guildRefresh: GuildRefresh;
}

/** The guild's banner in its faction's colour: faction, how many members are shown, the name big and the guild's totals; the roster's freshness and who leads it underneath. */
export default function GuildBanner({ guild, guildRefresh }: GuildBannerProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const style = GUILD_BANNER_STYLES[guild.faction] ?? GUILD_BANNER_FALLBACK;
  const chips = guildBannerChips(guildTotals(guild.members));
  const onBanner = { color: GUILD_BANNER.textColor, fontSize: fontSize.sm } as const;
  return (
    <View style={{ overflow: "hidden", borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={GUILD_TEST_IDS.banner}>
      <View style={{ gap: spacing.md, padding: spacing.lg, backgroundColor: style.color }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <Text style={{ ...onBanner, fontWeight: "600", paddingHorizontal: spacing.sm, borderRadius: radius.md, backgroundColor: GUILD_BANNER.chipBackground }}>
            {FACTION_LABELS[guild.faction] ?? guild.faction}
          </Text>
          {guild.roster_size === null ? null : <Text style={onBanner}>{GUILD_BANNER_COPY.shown(guild.members.length, guild.roster_size)}</Text>}
        </View>
        {/* The game's angle brackets would be read out as "less than". */}
        <Text accessibilityLabel={guild.name} accessibilityRole="header" style={{ color: GUILD_BANNER.textColor, fontSize: fontSize.xl, fontWeight: "800" }}>{`<${guild.name}>`}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {chips.map((chip) => {
            const Icon = CHIP_ICONS[chip.id];
            return (
              <View key={chip.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingVertical: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radius.full, backgroundColor: GUILD_BANNER.chipBackground }}>
                <Icon color={GUILD_BANNER.textColor} importantForAccessibility="no" size={GUILD_ICON_SIZES.chip} />
                <Text style={{ ...onBanner, fontWeight: "600" }}>{chip.text}</Text>
              </View>
            );
          })}
        </View>
      </View>
      <GuildBannerFooter guild={guild} guildRefresh={guildRefresh} />
    </View>
  );
}
