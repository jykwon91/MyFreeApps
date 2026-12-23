import { useEffect, useRef, useState } from "react";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { useSearchGuildRecipesQuery } from "../api/wowGuildApi";
import { guildWaitSeconds } from "../lib/guild/guildWait";
import type { GuildRecipeSearch } from "../types/guild/guildRecipeSearch";
import type { GuildRecipeSearchState } from "../types/guild/guildRecipeSearchState";
import { useGuildRateLimitHold } from "./useGuildRateLimitHold";

/**
 * The guild's recipe search for a phone screen. `query` is already trimmed and long enough ("" for none). A newer search keeps the
 * last answer on screen until its own arrives, so typing doesn't flash a placeholder per letter. A 429 holds every search back for the
 * wait the server named (no request is sent), then searches for whatever is typed by itself.
 */
export function useGuildRecipeSearch(slug: string, query: string): GuildRecipeSearchState {
  const { msLeft, hold } = useGuildRateLimitHold();
  const isHeld = msLeft > 0;
  const search = useSearchGuildRecipesQuery({ slug, query }, { skip: query === "" || isHeld });
  const [last, setLast] = useState<GuildRecipeSearch | null>(null);

  // Each failure is taken once: a held search that starts again hands back the old failure until its own answer arrives.
  const handled = useRef<unknown>(undefined);
  useEffect(() => {
    if (!search.error || search.isFetching || handled.current === search.error) return;
    handled.current = search.error;
    const seconds = guildWaitSeconds(search.error);
    if (seconds !== null) hold(seconds);
  }, [search.error, search.isFetching, hold]);

  const hasFailed = query !== "" && !isHeld && search.isError && !search.isFetching && !isCancelledRequest(search.error) && guildWaitSeconds(search.error) === null;
  // Only an answer to the words now typed is kept (`data` would bring back the one before a clear or a failure).
  if (query === "" || hasFailed) {
    if (last) setLast(null);
  } else if (search.currentData && search.currentData !== last) {
    setLast(search.currentData);
  }
  return {
    results: query === "" || hasFailed ? null : last,
    isSearching: query !== "" && !isHeld && search.isFetching,
    hasFailed,
    msLeft,
    retry: () => void search.refetch(),
  };
}
