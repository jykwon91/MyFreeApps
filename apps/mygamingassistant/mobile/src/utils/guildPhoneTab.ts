import { guildTabFromParams, withGuildTab } from "@mygamingassistant/api-client/wow/lib/guild/guildTabParams";
import type { GuildPhoneTab } from "../constants/wowGuild";

/** The tab a guild link opens on: the website's rule, which opens Home (the default) for a tab it doesn't know. */
export function guildPhoneTab(params: URLSearchParams): GuildPhoneTab {
  return guildTabFromParams(params);
}

/**
 * Whether the link opens a tab it doesn't name, or names one the website keeps out of the address: what the website's `withGuildTab` would change, so
 * `useGuildPhoneTab` writes it in place and clearing the search or filter that opened it (`?q=`, `?class=`) stays on that tab instead of falling back to Home.
 */
export function isGuildPhoneTabImplied(params: URLSearchParams): boolean {
  return withGuildTab(params, guildPhoneTab(params)).toString() !== params.toString();
}
