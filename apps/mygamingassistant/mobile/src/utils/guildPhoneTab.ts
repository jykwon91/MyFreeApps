import { GUILD_TAB_PARAM } from "@mygamingassistant/api-client/wow/data/guild/guildTabs";
import { RECIPE_SEARCH_PARAM } from "@mygamingassistant/api-client/wow/data/guild/recipeSearchConfig";
import { guildTabFromParams } from "@mygamingassistant/api-client/wow/lib/guild/guildTabParams";
import { GUILD_PHONE_DEFAULT_TAB, GUILD_PHONE_TABS, type GuildPhoneTab } from "../constants/wowGuild";

function isPhoneTab(tab: string): tab is GuildPhoneTab {
  return GUILD_PHONE_TABS.some((each) => each === tab);
}

/** The tab a guild link opens on: the website's rule, then the phone's default (Home) for a tab the phone doesn't have. */
export function guildPhoneTab(params: URLSearchParams): GuildPhoneTab {
  const tab = guildTabFromParams(params);
  return isPhoneTab(tab) ? tab : GUILD_PHONE_DEFAULT_TAB;
}

/** Whether a link names a tab the phone doesn't have (`?tab=help`, a recipe search): it would open Home, which is not what the link means. A bare `?me=` is fine. */
export function isUnbuiltGuildLink(params: URLSearchParams): boolean {
  const namesATab = params.has(GUILD_TAB_PARAM) || params.has(RECIPE_SEARCH_PARAM);
  return namesATab && !isPhoneTab(guildTabFromParams(params));
}

/**
 * Whether the open tab is one the link only implies, which `useGuildPhoneTab` writes into the route so that clearing the search or filter that opened it
 * (`?q=`, `?class=`) stays on that tab instead of falling back to Home: any link whose `?tab=` is missing or is not the tab it opens, except
 * one that simply names no tab and opens Home (a bare link, `?me=`, a board).
 */
export function isGuildPhoneTabImplied(params: URLSearchParams): boolean {
  const named = params.get(GUILD_TAB_PARAM);
  const tab = guildPhoneTab(params);
  if (named === null) return tab !== GUILD_PHONE_DEFAULT_TAB;
  return named !== tab;
}

/** The params with a tab picked, everything else (the roster's filters, `me`) kept. */
export function withGuildPhoneTab(current: URLSearchParams, tab: GuildPhoneTab): URLSearchParams {
  const next = new URLSearchParams(current);
  next.set(GUILD_TAB_PARAM, tab);
  return next;
}
