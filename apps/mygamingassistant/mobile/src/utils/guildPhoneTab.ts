import { GUILD_TAB_PARAM } from "@mygamingassistant/api-client/wow/data/guild/guildTabs";
import { RECIPE_SEARCH_PARAM } from "@mygamingassistant/api-client/wow/data/guild/recipeSearchConfig";
import { guildTabFromParams, withGuildTab } from "@mygamingassistant/api-client/wow/lib/guild/guildTabParams";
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
 * Whether the link opens a tab it doesn't name, or names one the website keeps out of the address: what the website's `withGuildTab` would change, so
 * `useGuildPhoneTab` writes it in place and clearing the search or filter that opened it (`?q=`, `?class=`) stays on that tab instead of falling back to Home.
 */
export function isGuildPhoneTabImplied(params: URLSearchParams): boolean {
  return withGuildTab(params, guildPhoneTab(params)).toString() !== params.toString();
}
