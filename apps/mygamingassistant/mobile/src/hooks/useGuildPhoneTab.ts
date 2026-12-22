import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo } from "react";
import type { GuildPhoneTab } from "../constants/wowGuild";
import { guildPhoneTab, isGuildPhoneTabImplied, withGuildPhoneTab } from "../utils/guildPhoneTab";

/**
 * The guild screen's open tab, kept in the route (`?tab=`) so a link opens it and Back returns to it; picking one replaces the entry.
 * A link that opens a tab without naming it (`?class=Mage`, a retired `?tab=week`) gets the tab written in, in place. Call it once per screen.
 */
export function useGuildPhoneTab(): [GuildPhoneTab, (tab: GuildPhoneTab) => void] {
  const [params, setParams] = useWowSearchParams();
  const tab = useMemo(() => guildPhoneTab(params), [params]);
  const pick = useCallback((next: GuildPhoneTab) => setParams((current) => withGuildPhoneTab(current, next), { replace: true }), [setParams]);
  // A route write sent in the commit that mounts the screen is dropped; a focus effect runs once the screen is in the navigator.
  useFocusEffect(
    useCallback(() => {
      if (isGuildPhoneTabImplied(params)) pick(tab);
    }, [params, pick, tab]),
  );
  return [tab, pick];
}
