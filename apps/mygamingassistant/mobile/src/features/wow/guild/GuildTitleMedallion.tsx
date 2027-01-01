import { GUILD_TITLE_TIER_STYLES } from "@mygamingassistant/api-client/wow/data/guild/titleTiers";
import type { GuildTitleTier } from "@mygamingassistant/api-client/wow/types/guild/guildTitleTier";
import type { WowSymbolName } from "@mygamingassistant/api-client/wow/types/wowSymbolName";
import { View } from "react-native";
import { GUILD_MEDALLION } from "../../../constants/wowGuild";
import { WOW_SYMBOLS } from "../../../constants/wowSymbols";
import CircleQuestionMark from "lucide-react-native/icons/circle-question-mark";

interface GuildTitleMedallionProps {
  icon: WowSymbolName;
  tier: GuildTitleTier;
  size: number;
}

/** A title's emblem: its icon in white on a dark disc with the tier's colour as its rim. Decorative: the title's name beside it says it all. */
export default function GuildTitleMedallion({ icon, tier, size }: GuildTitleMedallionProps) {
  const style = GUILD_TITLE_TIER_STYLES[tier];
  const Icon = WOW_SYMBOLS[icon] ?? CircleQuestionMark;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: GUILD_MEDALLION.rim, borderColor: style.accent, backgroundColor: style.fill, alignItems: "center", justifyContent: "center" }}
    >
      <Icon color={GUILD_MEDALLION.iconColor} size={size * GUILD_MEDALLION.iconShare} />
    </View>
  );
}
