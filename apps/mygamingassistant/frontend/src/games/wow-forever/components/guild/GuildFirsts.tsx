import { Trophy } from "lucide-react";
import { useId, useMemo } from "react";
import GuildFirstCard from "@/games/wow-forever/components/guild/GuildFirstCard";
import { FINISHED_RACES } from "@mygamingassistant/api-client/wow/data/guild/finishedRaces";
import { FIRSTS_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import {
  FIRSTS_GRID,
  FIRSTS_HEADING,
  FIRSTS_SECTION,
  FIRST_UNCLAIMED_CHIP,
} from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { guildFirsts } from "@mygamingassistant/api-client/wow/lib/guild/guildFirsts";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildMilestone } from "@mygamingassistant/api-client/wow/types/guild/guildMilestone";

interface GuildFirstsProps {
  milestones: readonly GuildMilestone[];
  members: readonly GuildMember[];
}

/**
 * The Firsts tab's showcase of firsts: a big card for every milestone someone reached first (and the Race to 60),
 * then the goals nobody has reached yet. Each first also gave its holder a permanent title (Titles tab, roster).
 */
export default function GuildFirsts({ milestones, members }: GuildFirstsProps) {
  const headingId = useId();
  const { claimed, unclaimed } = useMemo(() => guildFirsts(milestones, members, FINISHED_RACES, new Date()), [milestones, members]);
  return (
    <section aria-labelledby={headingId} className={FIRSTS_SECTION} data-testid="guild-firsts">
      <div>
        <h2 id={headingId} className={FIRSTS_HEADING}>
          <Trophy aria-hidden className="h-6 w-6 text-[#ff8000]" />
          {FIRSTS_COPY.heading}
        </h2>
        <p className="text-sm text-muted-foreground">{FIRSTS_COPY.tagline}</p>
      </div>
      {claimed.length === 0 ? (
        <p className="text-sm">{FIRSTS_COPY.none}</p>
      ) : (
        <ul className={FIRSTS_GRID} aria-label={FIRSTS_COPY.listLabel}>
          {claimed.map((first) => (
            <GuildFirstCard key={first.id} first={first} />
          ))}
        </ul>
      )}
      {unclaimed.length > 0 ? (
        <div className="space-y-1.5">
          <h3 className="text-sm font-bold">{FIRSTS_COPY.unclaimedHeading}</h3>
          <ul className="flex flex-wrap gap-1.5" aria-label={FIRSTS_COPY.unclaimedLabel}>
            {unclaimed.map((goal) => (
              <li key={goal} className={FIRST_UNCLAIMED_CHIP}>
                {goal}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">{FIRSTS_COPY.note}</p>
    </section>
  );
}
