import { GUILD_SHOUTOUT } from "@mygamingassistant/api-client/wow/data/guild/guildShoutout";
import { shoutoutDetail } from "@mygamingassistant/api-client/wow/lib/guild/guildShoutout";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import { useTheme } from "@platform/mobile";
import Heart from "lucide-react-native/icons/heart";
import { Text, View } from "react-native";
import { GUILD_HOME_COLORS, GUILD_HOME_ICON_SIZES, GUILD_HOME_TEST_IDS, GUILD_TINT } from "../../../../constants/wowGuildHome";
import GuildMemberName from "../GuildMemberName";

interface GuildShoutoutProps {
  members: readonly GuildMember[];
}

/** The top of Home: one member's card with a heart badge. Nothing when they aren't on the roster. */
export default function GuildShoutout({ members }: GuildShoutoutProps) {
  const { colors, spacing, radius, fontSize, isDark } = useTheme();
  const member = members.find((each) => each.slug === GUILD_SHOUTOUT.slug);
  if (!member) return null;
  const detail = shoutoutDetail(member.level, member.class_name);
  const badgeColor = GUILD_HOME_COLORS.shoutoutBadge[isDark ? "dark" : "light"];
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.lg, borderWidth: 2, borderRadius: radius.md, borderColor: `${GUILD_HOME_COLORS.shoutout}${GUILD_TINT.border}`, backgroundColor: `${GUILD_HOME_COLORS.shoutout}${GUILD_TINT.soft}` }}
      testID={GUILD_HOME_TEST_IDS.shoutout}
    >
      <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderWidth: 1, borderRadius: radius.full, borderColor: `${GUILD_HOME_COLORS.heart}${GUILD_TINT.edge}`, backgroundColor: `${GUILD_HOME_COLORS.heart}${GUILD_TINT.soft}` }}>
        <Heart color={badgeColor} fill={badgeColor} importantForAccessibility="no" size={GUILD_HOME_ICON_SIZES.badge} />
        <Text style={{ fontSize: fontSize.xs, fontWeight: "700", color: badgeColor, textTransform: "uppercase" }}>{GUILD_SHOUTOUT.badge}</Text>
      </View>
      <View>
        <GuildMemberName isLarge member={member} />
        {detail ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{detail}</Text> : null}
      </View>
    </View>
  );
}
