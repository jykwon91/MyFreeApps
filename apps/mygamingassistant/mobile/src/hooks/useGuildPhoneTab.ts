import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { useCallback, useMemo } from "react";
import type { GuildPhoneTab } from "../constants/wowGuild";
import { guildPhoneTab, withGuildPhoneTab } from "../utils/guildPhoneTab";

/** The guild screen's open tab, kept in the route (`?tab=`) so a link opens it and Back returns to it; picking one replaces the entry. */
export function useGuildPhoneTab(): [GuildPhoneTab, (tab: GuildPhoneTab) => void] {
  const [params, setParams] = useWowSearchParams();
  const tab = useMemo(() => guildPhoneTab(params), [params]);
  const pick = useCallback((next: GuildPhoneTab) => setParams((current) => withGuildPhoneTab(current, next), { replace: true }), [setParams]);
  return [tab, pick];
}
