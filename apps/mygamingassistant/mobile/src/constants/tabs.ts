import type { AppTab } from "@platform/mobile";

export const GAMES_TAB: AppTab = { name: "index", title: "Games" };
export const PACKAGES_TAB: AppTab = { name: "packages", title: "Packages" };
export const MORE_TAB: AppTab = { name: "more", title: "More" };

/** In the order the tab bar shows them. */
export const TABS: readonly AppTab[] = [GAMES_TAB, PACKAGES_TAB, MORE_TAB];
