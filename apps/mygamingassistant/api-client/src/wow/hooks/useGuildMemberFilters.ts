import { useCallback, useMemo } from "react";
import { useWowSearchParams } from "./useWowSearchParams";
import { GUILD_PARAMS } from "../data/guild/guildConfig";
import { filtersFromParams, paramsFromFilters } from "../lib/guild/guildMembers";
import type { GuildMemberFilters } from "../types/guild/guildMemberFilters";
import type { GuildMemberFiltersChange } from "../types/guild/guildMemberFiltersChange";

/**
 * The guild member list's search, filters and sort, kept in the URL so a
 * member's page and Back return to the same list. Changes replace the history
 * entry, so Back never walks through every keystroke, and leave the page's
 * other params (the leaderboard's) as they are.
 */
export function useGuildMemberFilters(): [GuildMemberFilters, (change: GuildMemberFiltersChange) => void] {
  const [params, setParams] = useWowSearchParams();
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const update = useCallback(
    (change: GuildMemberFiltersChange) =>
      setParams(
        (current) => {
          const merged = new URLSearchParams(current);
          for (const key of Object.values(GUILD_PARAMS)) merged.delete(key);
          for (const [key, value] of paramsFromFilters(change(filtersFromParams(current)))) merged.set(key, value);
          return merged;
        },
        { replace: true },
      ),
    [setParams],
  );
  return [filters, update];
}
