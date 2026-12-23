import { guideProfession, professionHref } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { professionName } from "@mygamingassistant/api-client/wow/lib/guild/guildRecipes";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_MESSAGES } from "../../../../constants/wowGuild";
import GameIcon from "../../shared/GameIcon";
import WowLink from "../../shared/WowLink";
import { useWowIconFileContext } from "../../shared/wowIconFileContext";

interface GuildRecipeProfessionProps {
  professionId: number;
}

/** The recipe's profession as a tag with its in-game icon, opening that profession's guide. */
export default function GuildRecipeProfession({ professionId }: GuildRecipeProfessionProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const guide = guideProfession(professionId);
  const name = professionName(professionId);
  const tag = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderWidth: 1, borderRadius: radius.full, borderColor: colors.border }}>
      {guide ? <GameIcon icon={icons ? professionIcon(guide, icons) : null} kind="profession" size={GUILD_ICON_SIZES.chip} /> : null}
      <Text style={{ fontSize: fontSize.xs, color: colors.foreground }}>{name}</Text>
    </View>
  );
  if (!guide) return tag;
  return (
    <WowLink fallback={tag} href={professionHref(guide)}>
      {(open) => (
        <Pressable accessibilityHint={GUILD_MESSAGES.openProfession} accessibilityLabel={name} accessibilityRole="link" onPress={open} style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}>
          {tag}
        </Pressable>
      )}
    </WowLink>
  );
}
