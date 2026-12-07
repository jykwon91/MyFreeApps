import GuildMemberLink from "@/games/wow-forever/components/guild/GuildMemberLink";
import GuildMemberTitles from "@/games/wow-forever/components/guild/GuildMemberTitles";
import GuildMemberStaleNote from "@/games/wow-forever/components/guild/GuildMemberStaleNote";
import GuildMemberDataAge from "@/games/wow-forever/components/guild/GuildMemberDataAge";
import GuildMemberProfessions from "@/games/wow-forever/components/guild/GuildMemberProfessions";
import GuildMemberSpec from "@/games/wow-forever/components/guild/GuildMemberSpec";
import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { knownItemLevel } from "@mygamingassistant/api-client/wow/lib/character/knownItemLevel";
import { rankLabel } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";

interface GuildMemberCardProps {
  member: GuildMember;
  rosterUpdatedAt: string | null;
  /** The member's guild titles; undefined for none. */
  titles: readonly GuildTitle[] | undefined;
  /** The Profession filter: listed first in the member's professions. "" for none. */
  profession: GuideProfession | "";
}

/** One member as a card (narrow screens). */
export default function GuildMemberCard({ member, rosterUpdatedAt, titles, profession }: GuildMemberCardProps) {
  const level = member.level === null ? null : `Level ${member.level}`;
  const known = knownItemLevel(member.item_level);
  const itemLevel = known === null ? null : `item level ${known}`;
  const details = [level, member.class_name, itemLevel, rankLabel(member.rank)].filter((d): d is string => Boolean(d));
  return (
    <li className="rounded-xl border bg-card px-3 pb-2">
      <GuildMemberLink member={member} />
      <GuildMemberTitles titles={titles} />
      <p className="text-sm text-muted-foreground">{details.join(" · ")}</p>
      <GuildMemberSpec member={member} className="mt-0.5 inline-flex items-center gap-1 text-sm text-muted-foreground" />
      <GuildMemberProfessions member={member} first={profession} className="mt-1 text-sm" />
      <GuildMemberStaleNote member={member} rosterUpdatedAt={rosterUpdatedAt} />
      <GuildMemberDataAge blizzard_updated_at={member.blizzard_updated_at} />
    </li>
  );
}
