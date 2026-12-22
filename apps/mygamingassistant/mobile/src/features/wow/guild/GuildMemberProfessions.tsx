import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { memberProfessions } from "@mygamingassistant/api-client/wow/lib/guild/guildMemberProfessions";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface GuildMemberProfessionsProps {
  member: GuildMember;
  /** The Profession filter, listed first; "" for none. */
  first: GuideProfession | "";
}

/** The member's professions, each with its icon, skill and rank: "Tailoring 148 / 225 Expert". */
export default function GuildMemberProfessions({ member, first }: GuildMemberProfessionsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const professions = memberProfessions(member, first);
  if (professions.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md, rowGap: spacing.xs }} testID={GUILD_TEST_IDS.memberProfessions}>
      {professions.map((p) => (
        <View key={p.profession} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <GameIcon icon={icons ? professionIcon(p.profession, icons) : null} kind="profession" size={GUILD_ICON_SIZES.profession} />
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
            {p.label} {p.skill}
            {p.rank ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}> {p.rank}</Text> : null}
          </Text>
        </View>
      ))}
    </View>
  );
}
