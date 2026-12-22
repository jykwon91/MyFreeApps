import { useCallback, useId } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import {
  GUILD_LEVEL_BANDS,
  GUILD_SEARCH_DEBOUNCE_MS,
  GUILD_SORT_DESCENDING_FIRST,
  GUILD_SORT_KEYS,
  GUILD_SORT_LABELS,
  type GuildSortKey,
} from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_ROSTER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { GUILD_CONTROL } from "@mygamingassistant/api-client/wow/data/guild/guildStyles";
import { useDelayedSearchText } from "@mygamingassistant/api-client/wow/hooks/useDelayedSearchText";
import { isSortKey } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildMemberFilters } from "@mygamingassistant/api-client/wow/types/guild/guildMemberFilters";
import type { GuildMemberFiltersChange } from "@mygamingassistant/api-client/wow/types/guild/guildMemberFiltersChange";

interface GuildMemberToolbarProps {
  filters: GuildMemberFilters;
  classes: readonly [string, number][];
  onChange: (change: GuildMemberFiltersChange) => void;
}

const SORT_KEYS = Object.keys(GUILD_SORT_LABELS) as GuildSortKey[];

/** Name search, class and level filters, and the sort — all kept in the URL (the profession chips sit above). */
export default function GuildMemberToolbar({ filters, classes, onChange }: GuildMemberToolbarProps) {
  const ids = { search: useId(), className: useId(), level: useId(), sort: useId() };
  const search = useCallback((query: string) => onChange((current) => ({ ...current, query })), [onChange]);
  const [query, setQuery] = useDelayedSearchText(filters.query, GUILD_SEARCH_DEBOUNCE_MS, search);

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" role="search" aria-label={GUILD_ROSTER_COPY.searchLabel}>
      <div className="space-y-1">
        <label htmlFor={ids.search} className="block text-sm font-medium">
          {GUILD_ROSTER_COPY.nameLabel}
        </label>
        <input
          id={ids.search}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={GUILD_ROSTER_COPY.searchPlaceholder}
          autoComplete="off"
          className={GUILD_CONTROL}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor={ids.className} className="block text-sm font-medium">
          {GUILD_ROSTER_COPY.classLabel}
        </label>
        <select
          id={ids.className}
          value={filters.className}
          onChange={(e) => {
            const className = e.target.value;
            onChange((current) => ({ ...current, className }));
          }}
          className={GUILD_CONTROL}
        >
          <option value="">{GUILD_ROSTER_COPY.anyClass}</option>
          {classes.map(([name, count]) => (
            <option key={name} value={name}>
              {GUILD_ROSTER_COPY.classOption(name, count)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={ids.level} className="block text-sm font-medium">
          {GUILD_ROSTER_COPY.levelLabel}
        </label>
        <select
          id={ids.level}
          value={filters.minLevel}
          onChange={(e) => {
            const minLevel = Number(e.target.value);
            onChange((current) => ({ ...current, minLevel }));
          }}
          className={GUILD_CONTROL}
        >
          {GUILD_LEVEL_BANDS.map((band) => (
            <option key={band} value={band}>
              {GUILD_ROSTER_COPY.levelBand(band)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={ids.sort} className="block text-sm font-medium">
          {GUILD_ROSTER_COPY.sortLabel}
        </label>
        <div className="flex gap-2">
          <select
            id={ids.sort}
            value={filters.sort}
            onChange={(e) => {
              const sort = e.target.value;
              if (isSortKey(sort)) onChange((current) => ({ ...current, sort, descending: GUILD_SORT_DESCENDING_FIRST.has(sort) }));
            }}
            className={GUILD_CONTROL}
          >
            {SORT_KEYS.filter((key) => key !== GUILD_SORT_KEYS.skill || filters.profession).map((key) => (
              <option key={key} value={key}>
                {GUILD_SORT_LABELS[key]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onChange((current) => ({ ...current, descending: !current.descending }))}
            className="min-h-[44px] min-w-[44px] shrink-0 rounded-md border flex items-center justify-center hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={GUILD_ROSTER_COPY.reverseLabel(filters.descending)}
          >
            {filters.descending ? <ArrowDown className="h-4 w-4" aria-hidden /> : <ArrowUp className="h-4 w-4" aria-hidden />}
          </button>
        </div>
      </div>
    </div>
  );
}
