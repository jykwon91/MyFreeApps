import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { GUILD_ROSTER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { isMemberStale } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { memberDetailLine } from "@mygamingassistant/api-client/wow/lib/guild/guildMemberDetails";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";
import { useTheme } from "@platform/mobile";
import Clock from "lucide-react-native/icons/clock";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import GuildMemberName from "./GuildMemberName";
import GuildMemberProfessions from "./GuildMemberProfessions";
import GuildMemberSpec from "./GuildMemberSpec";
import GuildMemberTitles from "./GuildMemberTitles";

interface GuildMemberRowProps {
  member: GuildMember;
  rosterUpdatedAt: string | null;
  /** The member's guild titles; undefined for none. */
  titles: readonly GuildTitle[] | undefined;
  /** The Profession filter: listed first in the member's professions. "" for none. */
  profession: GuideProfession | "";
}

/** One member as a card: name and titles, level, class and rank, spec, professions, and how old the data is. */
export default function GuildMemberRow({ member, rosterUpdatedAt, titles, profession }: GuildMemberRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs, paddingHorizontal: spacing.md, paddingBottom: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GUILD_TEST_IDS.member}>
      <GuildMemberName member={member} testID={GUILD_TEST_IDS.memberName} />
      <GuildMemberTitles titles={titles} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{memberDetailLine(member)}</Text>
      <GuildMemberSpec member={member} />
      <GuildMemberProfessions first={profession} member={member} />
      {isMemberStale(member, rosterUpdatedAt) ? (
        <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{GUILD_ROSTER_COPY.updatedAgo(relativeTime(member.refreshed_at))}</Text>
      ) : null}
      {member.blizzard_updated_at ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <Clock color={colors.mutedForeground} importantForAccessibility="no" size={GUILD_ICON_SIZES.clock} />
          <Text style={{ flex: 1, fontSize: fontSize.xs, color: colors.mutedForeground }}>{GUILD_ROSTER_COPY.dataAge(relativeTime(member.blizzard_updated_at))}</Text>
        </View>
      ) : null}
    </View>
  );
}
