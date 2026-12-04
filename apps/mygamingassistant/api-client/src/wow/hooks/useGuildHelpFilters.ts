import { useCallback, useMemo } from "react";
import { buildHelpParams, helpFiltersFromParams } from "../lib/guild/guildHelpParams";
import type { GuildHelpFilters } from "../types/guild/guildHelpFilters";
import { useWowSearchParams } from "./useWowSearchParams";

/** The guild "Help each other" tab's filters, read from and written to the URL (each change replaces history). */
export function useGuildHelpFilters(): [GuildHelpFilters, (patch: Partial<GuildHelpFilters>) => void] {
  const [params, setParams] = useWowSearchParams();
  const filters = useMemo(() => helpFiltersFromParams(params), [params]);
  const update = useCallback(
    (patch: Partial<GuildHelpFilters>) =>
      setParams((prev) => buildHelpParams(prev, { ...helpFiltersFromParams(prev), ...patch }), { replace: true }),
    [setParams],
  );
  return [filters, update];
}
