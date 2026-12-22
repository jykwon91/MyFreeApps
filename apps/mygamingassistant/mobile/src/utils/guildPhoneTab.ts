import { GUILD_TAB_PARAM } from "@mygamingassistant/api-client/wow/data/guild/guildTabs";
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

/** The params with a tab picked, everything else (the roster's filters, `me`) kept. */
export function withGuildPhoneTab(current: URLSearchParams, tab: GuildPhoneTab): URLSearchParams {
  const next = new URLSearchParams(current);
  next.set(GUILD_TAB_PARAM, tab);
  return next;
}
