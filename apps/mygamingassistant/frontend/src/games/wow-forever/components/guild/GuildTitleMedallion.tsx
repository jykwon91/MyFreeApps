import clsx from "clsx";
import {
  TITLE_ICON_SIZE,
  TITLE_MEDALLION,
  TITLE_MEDALLION_SIZE,
  TITLE_SHINE,
} from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { GUILD_TITLE_TIER_STYLES } from "@mygamingassistant/api-client/wow/data/guild/titleTiers";
import type { GuildTitleTier } from "@mygamingassistant/api-client/wow/types/guild/guildTitleTier";
import type { WowSymbolName } from "@mygamingassistant/api-client/wow/types/wowSymbolName";
import { WOW_SYMBOLS } from "@/games/wow-forever/web/wowSymbols";

interface GuildTitleMedallionProps {
  icon: WowSymbolName;
  tier: GuildTitleTier;
  size: keyof typeof TITLE_MEDALLION_SIZE;
}

/** A title's emblem: its icon on a shield in the tier's colours, with a slow shine across the epic and legendary ones. Decorative. */
export default function GuildTitleMedallion({ icon, tier, size }: GuildTitleMedallionProps) {
  const Icon = WOW_SYMBOLS[icon];
  const style = GUILD_TITLE_TIER_STYLES[tier];
  return (
    <span aria-hidden className={clsx(TITLE_MEDALLION, TITLE_MEDALLION_SIZE[size], style.medallion)}>
      <Icon className={TITLE_ICON_SIZE[size]} strokeWidth={2.25} />
      {style.shine ? <span className={TITLE_SHINE} /> : null}
    </span>
  );
}
