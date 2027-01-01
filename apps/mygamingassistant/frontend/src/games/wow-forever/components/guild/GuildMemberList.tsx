import { Button } from "@platform/ui";
import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import type { GuildSortKey } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_ROSTER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import GuildMemberCards from "@/games/wow-forever/components/guild/GuildMemberCards";
import GuildMemberTable from "@/games/wow-forever/components/guild/GuildMemberTable";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";

interface GuildMemberListProps {
  /** Already filtered and sorted. */
  members: readonly GuildMember[];
  total: number;
  rosterUpdatedAt: string | null;
  /** Each member's guild titles, by slug. */
  titles: ReadonlyMap<string, readonly GuildTitle[]>;
  /** The Profession filter: shows each member's skill in it. "" for none. */
  profession: GuideProfession | "";
  sort: GuildSortKey;
  descending: boolean;
  onSort: (column: GuildSortKey) => void;
  onClearFilters: () => void;
}

/** "Showing X of Y", then the members as a table or cards, or a way out when nothing matches. */
export default function GuildMemberList({
  members,
  total,
  rosterUpdatedAt,
  titles,
  profession,
  sort,
  descending,
  onSort,
  onClearFilters,
}: GuildMemberListProps) {
  return (
    <section className="space-y-2" aria-label={GUILD_ROSTER_COPY.listLabel}>
      <p role="status" className="text-sm text-muted-foreground">
        {GUILD_ROSTER_COPY.showing(members.length, total)}
      </p>
      {members.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-6 space-y-3 text-sm">
          <p>{GUILD_ROSTER_COPY.noMatch}</p>
          <Button variant="secondary" size="sm" onClick={onClearFilters} className="min-h-[44px]">
            {GUILD_ROSTER_COPY.clearFilters}
          </Button>
        </div>
      ) : (
        <>
          <GuildMemberTable members={members} rosterUpdatedAt={rosterUpdatedAt} titles={titles} profession={profession} sort={sort} descending={descending} onSort={onSort} />
          <GuildMemberCards members={members} rosterUpdatedAt={rosterUpdatedAt} titles={titles} profession={profession} />
          <p className="text-xs text-muted-foreground">{GUILD_ROSTER_COPY.rankNote}</p>
        </>
      )}
    </section>
  );
}
