import type { GuildTab } from "@mygamingassistant/api-client/wow/types/guild/guildTab";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { useCallback, useEffect, useMemo } from "react";
import { guildTabFromParams, withGuildTab } from "@mygamingassistant/api-client/wow/lib/guild/guildTabParams";
import { isGuildPhoneTabImplied } from "../utils/guildPhoneTab";

/**
 * The guild screen's open tab, kept in the route (`?tab=`) so a link opens it and Back returns to it; picking one replaces the entry.
 * A link that opens a tab without naming it (`?class=Mage`, a retired `?tab=week`) gets the tab written in, in place. Call it once per screen.
 */
export function useGuildPhoneTab(): [GuildTab, (tab: GuildTab) => void] {
  const [params, setParams] = useWowSearchParams();
  const tab = useMemo(() => guildTabFromParams(params), [params]);
  const pick = useCallback((next: GuildTab) => setParams((current) => withGuildTab(current, next), { replace: true }), [setParams]);
  useEffect(() => {
    if (isGuildPhoneTabImplied(params)) pick(tab);
  }, [params, pick, tab]);
  return [tab, pick];
}
