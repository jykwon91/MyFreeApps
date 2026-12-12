import type { GuildTab } from "../../types/guild/guildTab";

/** The guild page's tab in the URL (`?tab=roster`); left out for the first tab. */
export const GUILD_TAB_PARAM = "tab";
export const GUILD_TABS: readonly GuildTab[] = ["home", "firsts", "titles", "crafting", "roster", "help"];
export const GUILD_DEFAULT_TAB: GuildTab = "home";
export const GUILD_TAB_LABELS: Readonly<Record<GuildTab, string>> = {
  home: "Home",
  firsts: "Firsts",
  titles: "Titles",
  crafting: "Who can craft?",
  roster: "Roster",
  help: "Help each other",
};
/** Tabs that no longer exist, by the old `?tab=` value, and the tab that now holds what they showed. */
export const GUILD_LEGACY_TABS: Readonly<Record<string, GuildTab>> = {
  week: "home",
  arena: "home",
};
export const GUILD_TABS_LABEL = "Guild sections";
