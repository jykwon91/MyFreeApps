import { GUILD_ROSTER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import GuildMemberCard from "@/games/wow-forever/components/guild/GuildMemberCard";
import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";

interface GuildMemberCardsProps {
  members: readonly GuildMember[];
  rosterUpdatedAt: string | null;
  /** Each member's guild titles, by slug. */
  titles: ReadonlyMap<string, readonly GuildTitle[]>;
  /** The Profession filter; "" for none. */
  profession: GuideProfession | "";
}

/** The member list as cards (narrow screens). */
export default function GuildMemberCards({ members, rosterUpdatedAt, titles, profession }: GuildMemberCardsProps) {
  return (
    <ul className="md:hidden space-y-2" aria-label={GUILD_ROSTER_COPY.cardsLabel}>
      {members.map((m) => (
        <GuildMemberCard key={m.slug} member={m} rosterUpdatedAt={rosterUpdatedAt} titles={titles.get(m.slug)} profession={profession} />
      ))}
    </ul>
  );
}
