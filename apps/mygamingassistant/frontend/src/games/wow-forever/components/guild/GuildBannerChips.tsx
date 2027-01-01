import { Mountain, Swords, Trophy } from "lucide-react";
import { GUILD_BANNER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildBannerConfig";
import { guildBannerChips } from "@mygamingassistant/api-client/wow/lib/guild/guildBannerChips";
import type { GuildTotals } from "@mygamingassistant/api-client/wow/types/guild/guildTotals";

const CHIP_ICONS = { hks: Swords, dungeons: Mountain, cap: Trophy } as const;

interface GuildBannerChipsProps {
  totals: GuildTotals;
}

/** The banner's three brag chips: the guild's honorable kills and dungeon clears added up, and how many are at the level cap. */
export default function GuildBannerChips({ totals }: GuildBannerChipsProps) {
  const chips = guildBannerChips(totals).map((chip) => ({ ...chip, Icon: CHIP_ICONS[chip.id] }));
  return (
    <ul aria-label={GUILD_BANNER_COPY.totalsLabel} className="flex flex-wrap gap-2">
      {chips.map(({ id, Icon, text }) => (
        <li key={id} className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold ring-1 ring-white/25">
          <Icon aria-hidden className="h-4 w-4 shrink-0" />
          {text}
        </li>
      ))}
    </ul>
  );
}
