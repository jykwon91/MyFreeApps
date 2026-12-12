import clsx from "clsx";
import GuildMemberLink from "@/games/wow-forever/components/guild/GuildMemberLink";
import GuildPodiumRender from "@/games/wow-forever/components/guild/GuildPodiumRender";
import GuildTitleMedallion from "@/games/wow-forever/components/guild/GuildTitleMedallion";
import { FIRSTS_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { GUILD_MILESTONE_TIER } from "@mygamingassistant/api-client/wow/data/guild/guildMilestones";
import { FIRST_CARD, FIRST_CARD_HEADER, FIRST_CARD_HOLDER, FIRST_CARD_NEW, FIRST_NEW_BADGE } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { GUILD_TITLE_TIER_STYLES } from "@mygamingassistant/api-client/wow/data/guild/titleTiers";
import { formatShortDay } from "@mygamingassistant/api-client/wow/lib/guild/formatShortDay";
import type { GuildFirst } from "@mygamingassistant/api-client/wow/types/guild/guildFirst";

interface GuildFirstCardProps {
  first: GuildFirst;
}

/**
 * One first, big, stacked so the text gets the card's full width: the legendary medallion beside the title (or the
 * race's name) and what it was for; who did it, their render beside the name; the flavor line; and the day we first
 * saw it, when we know it. A first from the last week says "New".
 */
export default function GuildFirstCard({ first }: GuildFirstCardProps) {
  const style = GUILD_TITLE_TIER_STYLES[GUILD_MILESTONE_TIER];
  return (
    <li className={clsx(FIRST_CARD, first.isNew && FIRST_CARD_NEW)} data-testid="guild-first">
      <div className={FIRST_CARD_HEADER}>
        <GuildTitleMedallion icon={first.icon} tier={GUILD_MILESTONE_TIER} size="hero" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className={clsx("text-xl font-extrabold leading-tight", style.name)}>{first.title}</h3>
            {first.isNew ? <span className={FIRST_NEW_BADGE}>{FIRSTS_COPY.newBadge}</span> : null}
          </div>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{first.earnedFor}</p>
        </div>
      </div>
      <div className={FIRST_CARD_HOLDER}>
        <div className="min-w-0 flex-1">
          <GuildMemberLink member={first.holder} size="xl" />
        </div>
        <GuildPodiumRender slug={first.holder.slug} variant="first" />
      </div>
      {first.flavor ? <p className="text-sm italic text-muted-foreground">{first.flavor}</p> : null}
      {first.day ? <p className="text-xs text-muted-foreground">{FIRSTS_COPY.firstSeen(formatShortDay(first.day))}</p> : null}
    </li>
  );
}
