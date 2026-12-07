import { GUILD_MISSING_VALUE, GUILD_SORT_KEYS, type GuildSortKey } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_NUMBER_CELL } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import GuildMemberLink from "@/games/wow-forever/components/guild/GuildMemberLink";
import GuildMemberTitles from "@/games/wow-forever/components/guild/GuildMemberTitles";
import GuildMemberStaleNote from "@/games/wow-forever/components/guild/GuildMemberStaleNote";
import GuildMemberDataAge from "@/games/wow-forever/components/guild/GuildMemberDataAge";
import GuildMemberProfessions from "@/games/wow-forever/components/guild/GuildMemberProfessions";
import GuildMemberSpec from "@/games/wow-forever/components/guild/GuildMemberSpec";
import GuildSortHeader from "@/games/wow-forever/components/guild/GuildSortHeader";
import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { knownItemLevel } from "@mygamingassistant/api-client/wow/lib/character/knownItemLevel";
import { rankLabel } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";

interface GuildMemberTableProps {
  members: readonly GuildMember[];
  rosterUpdatedAt: string | null;
  /** Each member's guild titles, by slug. */
  titles: ReadonlyMap<string, readonly GuildTitle[]>;
  /** The Profession filter: listed first in each member's professions. "" for none. */
  profession: GuideProfession | "";
  sort: GuildSortKey;
  descending: boolean;
  onSort: (column: GuildSortKey) => void;
}

/** The member list as a sortable table (wider screens). */
export default function GuildMemberTable({ members, rosterUpdatedAt, titles, profession, sort, descending, onSort }: GuildMemberTableProps) {
  const header = { sort, descending, onSort };
  return (
    <div className="hidden md:block overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <caption className="sr-only">Guild members; select a column to sort</caption>
        <thead className="border-b text-left">
          <tr>
            <GuildSortHeader column={GUILD_SORT_KEYS.name} {...header} className="px-3" />
            <GuildSortHeader column={GUILD_SORT_KEYS.level} {...header} className="px-3 text-right" />
            <GuildSortHeader column={GUILD_SORT_KEYS.className} {...header} className="px-3" />
            <th scope="col" className="hidden px-3 font-medium lg:table-cell">
              Spec
            </th>
            <GuildSortHeader column={GUILD_SORT_KEYS.itemLevel} {...header} className="px-3 text-right" />
            <GuildSortHeader column={GUILD_SORT_KEYS.rank} {...header} className="px-3" />
            {profession ? (
              <GuildSortHeader column={GUILD_SORT_KEYS.skill} {...header} label="Professions" className="px-3" />
            ) : (
              <th scope="col" className="px-3 font-medium">
                Professions
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.slug} className="border-b last:border-b-0">
              <td className="px-3 py-1">
                <GuildMemberLink member={m} size="sm" />
                <GuildMemberTitles titles={titles.get(m.slug)} />
                <GuildMemberStaleNote member={m} rosterUpdatedAt={rosterUpdatedAt} />
                <GuildMemberDataAge blizzard_updated_at={m.blizzard_updated_at} />
              </td>
              <td className={GUILD_NUMBER_CELL}>{m.level ?? GUILD_MISSING_VALUE}</td>
              <td className="px-3 py-1">{m.class_name ?? GUILD_MISSING_VALUE}</td>
              <td className="hidden px-3 py-1 lg:table-cell">
                <GuildMemberSpec member={m} emptyText={GUILD_MISSING_VALUE} className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm" />
              </td>
              <td className={GUILD_NUMBER_CELL}>{knownItemLevel(m.item_level) ?? GUILD_MISSING_VALUE}</td>
              <td className="px-3 py-1">{rankLabel(m.rank) ?? GUILD_MISSING_VALUE}</td>
              <td className="px-3 py-1">
                <GuildMemberProfessions member={m} first={profession} emptyText={GUILD_MISSING_VALUE} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
