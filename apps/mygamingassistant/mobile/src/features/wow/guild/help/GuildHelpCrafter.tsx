import { GUILD_HELP_SELF_MADE } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { guideProfession } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { GuildMatchCrafter } from "@mygamingassistant/api-client/wow/types/guild/guildMatch";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES } from "../../../../constants/wowGuild";
import GameIcon from "../../shared/GameIcon";
import { useWowIconFileContext } from "../../shared/wowIconFileContext";
import GuildMemberName from "../GuildMemberName";

interface GuildHelpCrafterProps {
  crafter: GuildMatchCrafter;
  /** The member being helped makes it themselves. */
  isSelfMade: boolean;
}

/** Who in the guild makes it, with the profession's icon and their skill. */
export default function GuildHelpCrafter({ crafter, isSelfMade }: GuildHelpCrafterProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const guide = guideProfession(crafter.profession_id);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md, rowGap: spacing.xs }}>
      {isSelfMade ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{GUILD_HELP_SELF_MADE}</Text> : <GuildMemberName member={crafter} />}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
        {guide ? <GameIcon icon={icons ? professionIcon(guide, icons) : null} kind="profession" size={GUILD_ICON_SIZES.chip} /> : null}
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {crafter.profession_name} {crafter.skill}/{crafter.max_skill}
        </Text>
      </View>
    </View>
  );
}
