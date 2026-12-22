import { GUILD_TAB_PARAM } from "@mygamingassistant/api-client/wow/data/guild/guildTabs";
import { RECIPE_SEARCH_PARAM } from "@mygamingassistant/api-client/wow/data/guild/recipeSearchConfig";
import { guildTabFromParams } from "@mygamingassistant/api-client/wow/lib/guild/guildTabParams";
import { GUILD_PHONE_DEFAULT_TAB, GUILD_PHONE_TABS, type GuildPhoneTab } from "../constants/wowGuild";

function isPhoneTab(tab: string): tab is GuildPhoneTab {
  return GUILD_PHONE_TABS.some((each) => each === tab);
}

/** The tab a guild link opens on: the website's rule, then the phone's own default for a tab the phone doesn't have. */
export function guildPhoneTab(params: URLSearchParams): GuildPhoneTab {
  const tab = guildTabFromParams(params);
  return isPhoneTab(tab) ? tab : GUILD_PHONE_DEFAULT_TAB;
}

/** Whether a link names a tab the phone doesn't have (`?tab=home`, `?tab=help`, a recipe search): it would open Roster, which is not what the link means. A bare `?me=` is fine. */
export function isUnbuiltGuildLink(params: URLSearchParams): boolean {
  const namesATab = params.has(GUILD_TAB_PARAM) || params.has(RECIPE_SEARCH_PARAM);
  return namesATab && !isPhoneTab(guildTabFromParams(params));
}

/** The params with a tab picked, everything else (the roster's filters, `me`) kept. */
export function withGuildPhoneTab(current: URLSearchParams, tab: GuildPhoneTab): URLSearchParams {
  const next = new URLSearchParams(current);
  next.set(GUILD_TAB_PARAM, tab);
  return next;
}
