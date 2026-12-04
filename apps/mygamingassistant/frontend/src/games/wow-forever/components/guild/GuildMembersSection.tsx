import { useCallback, useMemo } from "react";
import GuildMemberList from "@/games/wow-forever/components/guild/GuildMemberList";
import GuildProfessionChips from "@/games/wow-forever/components/guild/GuildProfessionChips";
import GuildMemberToolbar from "@/games/wow-forever/components/guild/GuildMemberToolbar";
import { GUILD_SORT_DESCENDING_FIRST, type GuildSortKey } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { useGuildMemberFilters } from "@mygamingassistant/api-client/wow/hooks/useGuildMemberFilters";
import { professionCounts } from "@mygamingassistant/api-client/wow/lib/guild/guildMemberProfessions";
import { classCounts, filterMembers, filtersFromParams, sortMembers, withKnownChoices, withProfession } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildMemberFiltersChange } from "@mygamingassistant/api-client/wow/types/guild/guildMemberFiltersChange";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";

interface GuildMembersSectionProps {
  members: readonly GuildMember[];
  rosterUpdatedAt: string | null;
  /** Each member's guild titles, by slug. */
  titles: ReadonlyMap<string, readonly GuildTitle[]>;
}

/** The toolbar and the member list it filters and sorts. */
export default function GuildMembersSection({ members, rosterUpdatedAt, titles }: GuildMembersSectionProps) {
  const [urlFilters, setFilters] = useGuildMemberFilters();
  const classes = useMemo(() => classCounts(members), [members]);
  const professions = useMemo(() => professionCounts(members), [members]);
  const known = useCallback<GuildMemberFiltersChange>(
    (current) => withKnownChoices(current, classes.map(([name]) => name), professions.map((p) => p.id)),
    [classes, professions],
  );
  const filters = useMemo(() => known(urlFilters), [known, urlFilters]);
  const change = useCallback((next: GuildMemberFiltersChange) => setFilters((current) => next(known(current))), [setFilters, known]);
  const shown = useMemo(
    () => sortMembers(filterMembers(members, filters), filters),
    [members, filters],
  );

  const onSort = useCallback(
    (column: GuildSortKey) => {
      change((current) => {
        const descending = column === current.sort ? !current.descending : GUILD_SORT_DESCENDING_FIRST.has(column);
        return { ...current, sort: column, descending };
      });
    },
    [change],
  );
  const onProfession = useCallback(
    (profession: GuideProfession | "") => change((current) => withProfession(current, profession)),
    [change],
  );
  const onClearFilters = useCallback(() => change(() => filtersFromParams(new URLSearchParams())), [change]);

  return (
    <>
      <GuildProfessionChips
        professions={professions}
        value={filters.profession}
        onChange={onProfession}
        total={members.length}
      />
      <GuildMemberToolbar filters={filters} classes={classes} onChange={change} />
      <GuildMemberList
        members={shown}
        total={members.length}
        rosterUpdatedAt={rosterUpdatedAt}
        titles={titles}
        profession={filters.profession}
        sort={filters.sort}
        descending={filters.descending}
        onSort={onSort}
        onClearFilters={onClearFilters}
      />
    </>
  );
}
