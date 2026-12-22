import { characterClassId } from "@mygamingassistant/api-client/wow/lib/character/characterClassId";
import { resolveSpec } from "@mygamingassistant/api-client/wow/lib/guild/memberSpec";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import GameIcon from "../shared/GameIcon";

/** The member's main spec with its tree's icon ("Affliction"); nothing when it isn't known. */
export default function GuildMemberSpec({ member }: { member: GuildMember }) {
  const { colors, spacing, fontSize } = useTheme();
  const classId = member.class_name ? characterClassId(member.class_name) : undefined;
  const spec = resolveSpec(classId, member.talents);
  if (!spec) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }} testID={GUILD_TEST_IDS.memberSpec}>
      <GameIcon icon={spec.icon} kind="spell" size={GUILD_ICON_SIZES.spec} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{spec.name}</Text>
    </View>
  );
}
