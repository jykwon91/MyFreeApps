import type { AppTab } from "@platform/mobile";

export const GAMES_TAB: AppTab = { name: "index", title: "Games", webPath: "/" };

export const PACKAGES_COMING = {
  heading: "Lineup packages",
  body: "Your saved sets of lineups are coming to the app. They're on the website now.",
} as const;
export const PACKAGES_TAB: AppTab = { name: "packages", title: "Packages", webPath: "/packages" };
/** More has no page of its own: its one real row is Support MyFreeApps, so the tab maps to that web page. */
export const MORE_TAB: AppTab = { name: "more", title: "More", webPath: "/support-myfreeapps" };

/** In the order the tab bar shows them. */
export const TABS: readonly AppTab[] = [GAMES_TAB, PACKAGES_TAB, MORE_TAB];
