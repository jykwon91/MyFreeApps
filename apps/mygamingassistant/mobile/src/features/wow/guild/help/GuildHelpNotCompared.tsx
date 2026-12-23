import { GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_SIM_TEXT, SIM_NOT_COMPARED_SHOWN } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import type { SimNotComparedCraft } from "@mygamingassistant/api-client/wow/types/guild/sim/simNotComparedCraft";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ItemNameWithIcon from "../../items/ItemNameWithIcon";
import TextLink from "../../shared/TextLink";
import { GUILD_ICON_SIZES } from "../../../../constants/wowGuild";
import GuildHelpRecipeName from "./GuildHelpRecipeName";
import { useHelpFold } from "./helpOpenContext";

interface GuildHelpNotComparedProps {
  /** Read before the names: "Not compared...", or the slot. */
  label: string;
  foldKey: string;
  crafts: readonly SimNotComparedCraft[];
}

/** The crafts for a slot the sim can't run: the first few named, the rest behind a button. */
export default function GuildHelpNotCompared({ label, foldKey, crafts }: GuildHelpNotComparedProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, toggle] = useHelpFold(foldKey);
  if (crafts.length === 0) return null;
  const shown = isOpen ? crafts : crafts.slice(0, SIM_NOT_COMPARED_SHOWN);
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{label}:</Text>
      {shown.map((craft) => (
        <View key={craft.spell} style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.xs }}>
          {craft.itemId !== null ? <ItemNameWithIcon isInline itemId={craft.itemId} name={craft.name} size={GUILD_ICON_SIZES.profession} /> : <GuildHelpRecipeName name={craft.name} professionId={craft.professionId} spell={craft.spell} />}
          {craft.itemLevel === null ? null : <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GUILD_HELP_TEXT.itemLevel(craft.itemLevel)}</Text>}
        </View>
      ))}
      {crafts.length > SIM_NOT_COMPARED_SHOWN ? <TextLink isExpanded={isOpen} label={isOpen ? GUILD_SIM_TEXT.showFewer : GUILD_SIM_TEXT.showAll(crafts.length)} onPress={toggle} /> : null}
    </View>
  );
}
