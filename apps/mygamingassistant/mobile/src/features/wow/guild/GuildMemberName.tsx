import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CLASS_COLORS } from "@mygamingassistant/api-client/wow/data/guild/classColors";
import { characterClassId } from "@mygamingassistant/api-client/wow/lib/character/characterClassId";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildMemberName as GuildMemberNameData } from "@mygamingassistant/api-client/wow/types/guild/guildMemberName";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { GUILD_MESSAGES } from "../../../constants/wowGuild";
import WowLink from "../shared/WowLink";

interface GuildMemberNameProps {
  member: GuildMemberNameData;
  /** A hero's name: the guild master's, or a title's holder. */
  isLarge?: boolean;
  testID?: string;
}

/** A member's name, bold in their class colour, opening their character. */
export default function GuildMemberName({ member, isLarge = false, testID }: GuildMemberNameProps) {
  const { colors, fontSize, isDark } = useTheme();
  const name = memberFullName(member);
  const classId = member.class_name ? characterClassId(member.class_name) : undefined;
  const color = classId ? CLASS_COLORS[classId][isDark ? "dark" : "light"] : colors.foreground;
  const style = { color, fontSize: isLarge ? fontSize.xl : fontSize.md, fontWeight: "700" } as const;
  return (
    <WowLink fallback={<Text style={style}>{name}</Text>} href={`${CHARACTER_PAGE_PATH}/${member.slug}`}>
      {(open) => (
        <Pressable accessibilityHint={GUILD_MESSAGES.openCharacter} accessibilityRole="link" onPress={open} style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", alignSelf: "flex-start" }} testID={testID}>
          <Text style={style}>{name}</Text>
        </Pressable>
      )}
    </WowLink>
  );
}
