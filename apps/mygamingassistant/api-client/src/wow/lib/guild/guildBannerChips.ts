import { GUILD_BANNER_COPY } from "../../data/guild/guildBannerConfig";
import { formatWhole } from "../character/formatWhole";
import type { GuildBannerChip } from "../../types/guild/guildBannerChip";
import type { GuildTotals } from "../../types/guild/guildTotals";

/** The banner's three brag chips: the guild's honorable kills and dungeon clears added up, and how many are at the level cap. */
export function guildBannerChips(totals: GuildTotals): GuildBannerChip[] {
  return [
    { id: "hks", text: `${formatWhole(totals.honorableKills)} ${GUILD_BANNER_COPY.honorableKills}` },
    { id: "dungeons", text: `${formatWhole(totals.dungeonsCompleted)} ${GUILD_BANNER_COPY.dungeonsCompleted}` },
    { id: "cap", text: GUILD_BANNER_COPY.atCap(totals.atCap, totals.members) },
  ];
}
