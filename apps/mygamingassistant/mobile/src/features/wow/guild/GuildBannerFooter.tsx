import { GUILD_BANNER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildBannerConfig";
import { guildRosterStatus, unlistedMemberDetails } from "@mygamingassistant/api-client/wow/lib/guild/guildRosterStatus";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { GuildRefresh } from "@mygamingassistant/api-client/wow/types/guild/guildRefresh";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";
import { useTheme } from "@platform/mobile";
import Crown from "lucide-react-native/icons/crown";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import Disclosure from "../shared/Disclosure";
import GuildMemberName from "./GuildMemberName";
import GuildRefreshButton from "./GuildRefreshButton";

interface GuildBannerFooterProps {
  guild: GuildResponse;
  guildRefresh: GuildRefresh;
}

/** Under the banner on the screen's own colours: the guild master, how fresh the roster is, and who isn't listed. */
export default function GuildBannerFooter({ guild, guildRefresh }: GuildBannerFooterProps) {
  const { colors, spacing, fontSize } = useTheme();
  const master = guild.members.find((m) => m.rank === 0);
  const { missing, unlisted, updatedAt, isStale: stale } = guildRosterStatus(guild);
  if (!master && !updatedAt && !guild.can_refresh && missing === 0) return null;
  const note = { fontSize: fontSize.xs, color: colors.mutedForeground } as const;
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, backgroundColor: colors.card }}>
      {master ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
          <Crown color={colors.mutedForeground} importantForAccessibility="no" size={GUILD_ICON_SIZES.chip} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GUILD_BANNER_COPY.master}</Text>
          <GuildMemberName isLarge member={master} />
        </View>
      ) : null}
      {updatedAt ? (
        <Text style={note}>
          {GUILD_BANNER_COPY.rosterUpdated(stale)} {relativeTime(updatedAt)}
        </Text>
      ) : null}
      {guild.can_refresh ? <GuildRefreshButton guildRefresh={guildRefresh} /> : null}
      {missing > 0 ? <Text style={note}>{GUILD_BANNER_COPY.missing(missing)}</Text> : null}
      {unlisted.length > 0 ? (
        <Disclosure label={GUILD_BANNER_COPY.unlistedSummary}>
          <View style={{ gap: spacing.xs }} testID={GUILD_TEST_IDS.unlisted}>
            {unlisted.map((member, index) => {
              const details = unlistedMemberDetails(member);
              return (
                <Text key={index} style={note}>
                  <Text style={{ fontWeight: "600", color: colors.foreground }}>{member.name ?? GUILD_BANNER_COPY.unlistedUnreadable}</Text>
                  {details === null ? "" : ` · ${details}`}
                </Text>
              );
            })}
            {updatedAt ? (
              <Text style={note}>
                {GUILD_BANNER_COPY.unlistedAsOf} {relativeTime(updatedAt)}.
              </Text>
            ) : null}
          </View>
        </Disclosure>
      ) : null}
      {stale ? <Text style={note}>{GUILD_BANNER_COPY.stale}</Text> : null}
      {guild.can_refresh ? <Text style={note}>{GUILD_BANNER_COPY.refreshExplainer}</Text> : null}
    </View>
  );
}
