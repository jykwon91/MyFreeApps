import type { AppTab } from "@platform/mobile";

export const GAMES_TAB: AppTab = { name: "index", title: "Games", webPath: "/" };

export const GAMES_COMING = {
  heading: "Valorant and CS2 lineups",
  body: "Grenade and utility lineups for every map are coming to the app. They're on the website now. The WoW Forever guides are already here, under More.",
} as const;

export const PACKAGES_COMING = {
  heading: "Lineup packages",
  body: "Your saved sets of lineups are coming to the app. They're on the website now.",
} as const;
export const PACKAGES_TAB: AppTab = { name: "packages", title: "Packages", webPath: "/packages" };
/** More has no page of its own: it stands in for the WoW Forever hub, which leads its menu. */
export const MORE_TAB: AppTab = { name: "more", title: "More", webPath: "/wow-forever" };

/** In the order the tab bar shows them: the website's public pages, then the rest. */
export const TABS: readonly AppTab[] = [GAMES_TAB, PACKAGES_TAB, MORE_TAB];
