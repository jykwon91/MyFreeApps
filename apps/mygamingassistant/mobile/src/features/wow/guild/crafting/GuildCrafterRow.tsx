import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { characterClassId } from "@mygamingassistant/api-client/wow/lib/character/characterClassId";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { crafterSkill, crafterSkillSpoken } from "@mygamingassistant/api-client/wow/lib/guild/guildRecipes";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildCrafter } from "@mygamingassistant/api-client/wow/types/guild/guildCrafter";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_MESSAGES, GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import { useMemberClassColor } from "../../../../hooks/useMemberClassColor";
import GameIcon from "../../shared/GameIcon";
import WowLink from "../../shared/WowLink";

interface GuildCrafterRowProps {
  crafter: GuildCrafter;
}

/** A member who knows a recipe: their name in class colour, class icon and name, and skill, the whole row opening their character. */
export default function GuildCrafterRow({ crafter }: GuildCrafterRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const color = useMemberClassColor(crafter.class_name);
  const name = memberFullName(crafter);
  const classId = crafter.class_name ? characterClassId(crafter.class_name) : undefined;
  const skill = crafterSkill(crafter);
  const body = (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md, rowGap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "700", color }}>{name}</Text>
      {crafter.class_name ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          {classId ? <GameIcon icon={classIcon(classId)} kind="unknown" size={GUILD_ICON_SIZES.chip} /> : null}
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{crafter.class_name}</Text>
        </View>
      ) : null}
      {skill ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{skill}</Text> : null}
    </View>
  );
  return (
    <WowLink fallback={<View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }} testID={GUILD_TEST_IDS.crafter}>{body}</View>} href={`${CHARACTER_PAGE_PATH}/${crafter.slug}`}>
      {(open) => (
        <Pressable
          accessibilityHint={GUILD_MESSAGES.openCharacter}
          accessibilityLabel={GUILD_MESSAGES.crafterLabel(name, crafter.class_name, crafterSkillSpoken(crafter))}
          accessibilityRole="link"
          onPress={open}
          style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
          testID={GUILD_TEST_IDS.crafter}
        >
          {body}
        </Pressable>
      )}
    </WowLink>
  );
}
